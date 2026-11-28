import { LivePriceGrid } from '@components/LivePriceGrid';
import { CONNECTION_STATUS_VIEW } from '@components/connectionStatusView';
import { useMarketStore } from '@store/useMarketStore';

export default function DashboardRoot(): React.JSX.Element {
    const connectionStatus = useMarketStore((state) => state.connectionStatus);
    const error = useMarketStore((state) => state.webSocketConnectionError);
    const { dot, label } = CONNECTION_STATUS_VIEW[connectionStatus];

    return (
        <div className="min-h-screen bg-black text-gray-100 p-6 font-sans">
            <header className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-gray-800 pb-4 gap-4">
                <div>
                    <h1 className="text-2xl font-extrabold tracking-tight text-white">Crypto Terminal Pro</h1>
                    <p className="text-sm text-gray-400">Real-time multiplexed asset analytical metrics.</p>
                </div>

                {/* Network Connection Health Status Banner Widget */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-900 border border-gray-800 text-xs">
                    <span className={`w-2 h-2 rounded-full ${dot}`} />
                    <span className="font-mono text-gray-300">
                        {label}
                    </span>
                </div>
            </header>

            {/* Global Error Context Warning Notifications Banner */}
            {error && (
                <div className="mb-6 p-4 bg-red-950/40 border border-red-900/60 rounded-xl text-sm text-red-400 font-mono">
                    ⚠️ {error}
                </div>
            )}

            <main>
                {/* Render the high-efficiency isolated layout tile element matrix grid */}
                <LivePriceGrid />
            </main>
        </div>
    );
}
