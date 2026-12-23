import { Component, type ReactNode } from "react";
import { useI18n } from "../../lib/i18n";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/misc";

/** A fault in one page shows a message there; the rest of the window keeps working. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    return this.state.error ? <PageError error={this.state.error} onRetry={() => this.setState({ error: null })} /> : this.props.children;
  }
}

function PageError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <EmptyState title={t("err.page.title")} text={t("err.page.text")} action={
      <div className="flex flex-col items-center gap-4">
        <Button variant="primary" onClick={onRetry}>{t("a.retry")}</Button>
        <details className="max-w-lg text-start text-[12px] text-muted"><summary className="cursor-default text-center">{t("c.techDetails")}</summary>
          <pre dir="ltr" className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-surface-2 p-3">{error.stack || error.message}</pre></details>
      </div>} />
  );
}
