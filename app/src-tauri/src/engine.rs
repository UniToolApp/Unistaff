//! The Python engine runs as a child process and talks JSON-RPC, one JSON object per line on stdin/stdout.
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

type Pending = Arc<Mutex<HashMap<u64, Sender<Value>>>>;

struct Running {
    child: Child,
    stdin: ChildStdin,
}

pub struct Engine {
    cmd: (PathBuf, Vec<String>),
    data_dir: PathBuf,
    running: Mutex<Option<Running>>,
    pending: Pending,
    seq: AtomicU64,
}

impl Engine {
    pub fn new(cmd: (PathBuf, Vec<String>), data_dir: PathBuf) -> Self {
        Engine { cmd, data_dir, running: Mutex::new(None), pending: Arc::new(Mutex::new(HashMap::new())), seq: AtomicU64::new(1) }
    }

    pub fn data_dir(&self) -> &PathBuf {
        &self.data_dir
    }

    fn spawn(&self) -> Result<Running, String> {
        let _ = std::fs::create_dir_all(&self.data_dir);
        let mut c = Command::new(&self.cmd.0);
        c.args(&self.cmd.1)
            .arg("--stdio")
            .arg("--data-dir")
            .arg(&self.data_dir)
            .env("PYTHONIOENCODING", "utf-8")
            .env("PYTHONUTF8", "1")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = c.spawn().map_err(|e| format!("cannot start the engine: {e}"))?;
        let stdin = child.stdin.take().ok_or("no stdin")?;
        let stdout = child.stdout.take().ok_or("no stdout")?;
        let stderr = child.stderr.take();
        let pending = self.pending.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
                if let Some(id) = v.get("id").and_then(Value::as_u64) {
                    if let Some(tx) = pending.lock().unwrap().remove(&id) {
                        let _ = tx.send(v);
                    }
                }
            }
            // engine exited: fail everything still waiting
            for (_, tx) in pending.lock().unwrap().drain() {
                let _ = tx.send(json!({"error": {"code": "engine_down", "message": "The engine stopped"}}));
            }
        });
        let log = self.data_dir.join("engine-crash.log");
        if let Some(err) = stderr {
            std::thread::spawn(move || {
                let mut buf = Vec::new();
                for line in BufReader::new(err).lines().map_while(Result::ok) {
                    buf.push(line);
                    if buf.len() > 400 {
                        buf.drain(..200);
                    }
                    let _ = std::fs::write(&log, buf.join("\n"));
                }
            });
        }
        Ok(Running { child, stdin })
    }

    fn ensure(&self) -> Result<(), String> {
        let mut r = self.running.lock().unwrap();
        let alive = match r.as_mut() {
            Some(x) => matches!(x.child.try_wait(), Ok(None)),
            None => false,
        };
        if !alive {
            *r = Some(self.spawn()?);
        }
        Ok(())
    }

    pub fn call(&self, method: &str, params: Value) -> Result<Value, String> {
        self.ensure()?;
        let id = self.seq.fetch_add(1, Ordering::SeqCst);
        let (tx, rx) = channel();
        self.pending.lock().unwrap().insert(id, tx);
        let line = json!({"id": id, "method": method, "params": params}).to_string() + "\n";
        {
            let mut r = self.running.lock().unwrap();
            let running = r.as_mut().ok_or("engine not running")?;
            if let Err(e) = running.stdin.write_all(line.as_bytes()).and_then(|_| running.stdin.flush()) {
                self.pending.lock().unwrap().remove(&id);
                *r = None;
                return Err(format!("engine pipe closed: {e}"));
            }
        }
        match rx.recv_timeout(Duration::from_secs(600)) {
            Ok(v) => {
                if v.pointer("/error/code").and_then(Value::as_str) == Some("engine_down") {
                    return Err("The engine stopped".into());
                }
                Ok(v)
            }
            Err(_) => {
                self.pending.lock().unwrap().remove(&id);
                Err("The engine did not answer".into())
            }
        }
    }

    pub fn restart(&self) -> Result<(), String> {
        self.stop();
        self.ensure()
    }

    pub fn stop(&self) {
        if let Some(mut r) = self.running.lock().unwrap().take() {
            let _ = r.child.kill();
            let _ = r.child.wait();
        }
    }
}
