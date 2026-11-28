import { type ConnectionStatus } from '../core/connection';

interface ConnectionStatusView {
    dot: string;
    label: string;
}

// One place to define how each connection status looks. Record<> makes TypeScript
// catch any status that is added but not given a presentation.
export const CONNECTION_STATUS_VIEW: Record<ConnectionStatus, ConnectionStatusView> = {
    connecting: { dot: 'bg-amber-500 animate-pulse', label: 'CONNECTING...' },
    open: { dot: 'bg-green-500', label: 'TUNNEL ONLINE' },
    reconnecting: { dot: 'bg-red-500 animate-ping', label: 'TUNNEL RECONNECTING' },
    closed: { dot: 'bg-gray-600', label: 'TUNNEL CLOSED' },
};
