import { SimplePage } from "./_simple";
export default function Training({ route }: { route: string[] }) {
  return <SimplePage title="trn.title" sub="trn.sub" route={route} kind="training" />;
}
