import React from 'react';

/**
 * Catches render errors anywhere below it and shows a readable message
 * instead of a blank page.
 *
 * Why this exists: the storefront mounts a three.js canvas in the entrance
 * animation. On a device or browser without WebGL that canvas throws during
 * render, and without a boundary the throw unmounts the whole tree — the
 * visitor gets a black screen with no explanation. Anything else that throws
 * during render (bad data from the API, a missing field) has the same effect.
 *
 * Styling is inline on purpose: the boundary has to work even when the
 * failure is in the CSS pipeline or a font/CDN request.
 */
interface ErrorBoundaryProps {
    children: React.ReactNode;
}

interface ErrorBoundaryState {
    error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = { error: null };

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        // Kept in the console so the real cause is still visible in devtools.
        console.error('Unhandled render error:', error, info.componentStack);
    }

    private reload = () => {
        window.location.reload();
    };

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;

        return (
            <div
                style={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '24px',
                    background: '#050505',
                    color: '#fafafa',
                    fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
                    textAlign: 'center',
                }}
            >
                <div style={{ maxWidth: '420px' }}>
                    <p
                        style={{
                            margin: 0,
                            fontSize: '10px',
                            letterSpacing: '0.3em',
                            textTransform: 'uppercase',
                            color: '#f59e0b',
                            fontWeight: 800,
                        }}
                    >
                        Gym Pyramids
                    </p>
                    <h1
                        style={{
                            margin: '16px 0 8px',
                            fontSize: '26px',
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            fontWeight: 900,
                        }}
                    >
                        This page did not load
                    </h1>
                    <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6, color: '#a1a1aa' }}>
                        Something went wrong on our side, not yours. Reload the page to try again, and
                        if it keeps happening, come back in a little while.
                    </p>
                    <button
                        type="button"
                        onClick={this.reload}
                        style={{
                            marginTop: '24px',
                            padding: '14px 28px',
                            borderRadius: '14px',
                            border: 'none',
                            background: '#f59e0b',
                            color: '#050505',
                            fontSize: '11px',
                            fontWeight: 900,
                            letterSpacing: '0.2em',
                            textTransform: 'uppercase',
                            cursor: 'pointer',
                        }}
                    >
                        Reload
                    </button>
                    <p style={{ marginTop: '20px', fontSize: '10px', color: '#52525b' }}>
                        {error.message}
                    </p>
                </div>
            </div>
        );
    }
}

export default ErrorBoundary;
