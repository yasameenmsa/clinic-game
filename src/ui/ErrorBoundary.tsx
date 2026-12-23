import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error): void {
    console.error('Clinic game crashed:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="page">
          <div className="page__inner">
            <h1 className="page__title">حدث خطأ غير متوقع</h1>
            <p className="page__lead">
              تقدمك محفوظ على الجهاز. إعادة تحميل الصفحة هترجعك للعبة من غير ما تخسر حاجة.
            </p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => window.location.reload()}
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
