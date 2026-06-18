import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error("ErrorBoundary caught:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen items-center justify-center bg-[#F5DEB3] p-8">
          <div className="w-full max-w-md rounded-2xl bg-white/90 p-8 shadow-xl text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#C62828]/10">
              <AlertTriangle size={32} className="text-[#C62828]" />
            </div>
            <h2 className="text-xl font-bold text-[#003366] mb-2">Xatolik yuz berdi</h2>
            <p className="text-sm text-[#003366]/70 mb-4">
              Kutilmagan xatolik. Iltimos, sahifani qayta yuklang.
            </p>
            {this.state.error && (
              <details className="mb-4 text-left rounded-lg bg-[#003366]/5 p-3">
                <summary className="text-xs font-medium text-[#003366] cursor-pointer">
                  Texnik tafsilotlar
                </summary>
                <pre className="mt-2 text-xs text-[#C62828] overflow-auto max-h-32">
                  {this.state.error.message}
                </pre>
              </details>
            )}
            <button
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 rounded-xl bg-[#003366] px-6 py-3 text-sm font-semibold text-white hover:bg-[#002244]"
            >
              <RefreshCw size={16} /> Qayta urinish
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
