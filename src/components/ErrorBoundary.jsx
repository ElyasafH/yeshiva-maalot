import React from "react";

export default class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error("UI crashed:", error, info?.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-sm space-y-3 p-6 text-center">
          <h1 className="font-display text-xl font-black text-brand-900">משהו השתבש</h1>
          <p className="text-sm text-brand-700">
            אירעה תקלה בתצוגה. הדיווחים והנתונים לא נפגעו. רענן את הדף כדי להמשיך.
          </p>
          <button type="button" className="btn btn-primary w-full" onClick={() => window.location.reload()}>
            רענן את הדף
          </button>
        </div>
      </div>
    );
  }
}
