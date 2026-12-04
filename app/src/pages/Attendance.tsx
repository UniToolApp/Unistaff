import { SimplePage } from "./_simple";
export default function Attendance({ route }: { route: string[] }) {
  return <SimplePage title="att.title" sub="att.sub" route={route} kind="attendance" />;
}
