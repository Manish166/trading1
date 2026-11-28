// Transport-agnostic connection vocabulary shared by the socket layer and the UI store.
export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface ConnectionState {
    status: ConnectionStatus;
    error: string | null;
}
