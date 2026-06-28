import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/global.css";

interface RuntimeErrorBoundaryState {
  error: Error | null;
}

class RuntimeErrorBoundary extends React.Component<
  React.PropsWithChildren,
  RuntimeErrorBoundaryState
> {
  state: RuntimeErrorBoundaryState = {
    error: null,
  };

  static getDerivedStateFromError(error: Error): RuntimeErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Physics Quiz Tracker runtime error", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="main-frame">
          <section className="state-panel error-state">
            <p className="eyebrow">Runtime error</p>
            <h1>Physics Quiz Tracker</h1>
            <p>頁面載入時發生錯誤，不會顯示白屏。</p>
            <pre className="error-detail">{this.state.error.message}</pre>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

const root = document.getElementById("root");

if (!root) {
  document.body.innerHTML =
    '<main class="main-frame"><section class="state-panel error-state"><h1>Physics Quiz Tracker</h1><p>找不到 #root，React 無法掛載。</p></section></main>';
} else {
  createRoot(root).render(
    <React.StrictMode>
      <RuntimeErrorBoundary>
        <App />
      </RuntimeErrorBoundary>
    </React.StrictMode>
  );
}
