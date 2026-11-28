import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ConnectionState } from '../core/connection';
import { selectIsConnected, useMarketStore } from '../store/useMarketStore';
import { MarketDataService } from './MarketDataService';

class FakeWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    static instances: FakeWebSocket[] = [];

    url: string;
    readyState = FakeWebSocket.CONNECTING;
    onopen: ((event: Event) => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    onclose: ((event: CloseEvent) => void) | null = null;
    sent: string[] = [];

    constructor(url: string) {
        this.url = url;
        FakeWebSocket.instances.push(this);
    }

    send(data: string): void {
        this.sent.push(data);
    }

    close(): void {
        this.readyState = FakeWebSocket.CLOSED;
    }

    open(): void {
        this.readyState = FakeWebSocket.OPEN;
        this.onopen?.({} as Event);
    }

    emitError(): void {
        this.onerror?.({} as Event);
    }

    emitMessage(data: unknown): void {
        this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
    }

    closeFromServer(): void {
        this.readyState = FakeWebSocket.CLOSED;
        this.onclose?.({} as CloseEvent);
    }
}

const latest = (states: ConnectionState[]): ConnectionState => states[states.length - 1]!;
const newService = (states: ConnectionState[]): MarketDataService =>
    new MarketDataService({
        streamUrl: 'wss://test.invalid/stream',
        onConnectionStateChange: (state) => states.push(state),
    });

describe('MarketDataService connection status', () => {
    beforeEach(() => {
        FakeWebSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeWebSocket);
        vi.spyOn(console, 'log').mockImplementation(() => { });
        vi.spyOn(console, 'warn').mockImplementation(() => { });
        vi.spyOn(console, 'error').mockImplementation(() => { });
        useMarketStore.setState({ connectionStatus: 'connecting', webSocketConnectionError: null });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('publishes connecting, then open with no error', () => {
        const states: ConnectionState[] = [];
        const service = newService(states);

        service.connect();
        expect(states).toEqual([{ status: 'connecting', error: null }]);

        FakeWebSocket.instances[0]!.open();
        expect(latest(states)).toEqual({ status: 'open', error: null });
    });

    it('reports network errors without changing the open status', () => {
        const states: ConnectionState[] = [];
        const service = newService(states);

        service.connect();
        FakeWebSocket.instances[0]!.open();
        FakeWebSocket.instances[0]!.emitError();

        expect(latest(states)).toEqual({ status: 'open', error: 'Network connection error.' });
    });

    it('surfaces server warning envelopes as errors', () => {
        const states: ConnectionState[] = [];
        const service = newService(states);

        service.connect();
        FakeWebSocket.instances[0]!.open();
        FakeWebSocket.instances[0]!.emitMessage({ code: 0, msg: 'not subscribed' });

        expect(latest(states)).toEqual({ status: 'open', error: 'Server Warning: not subscribed' });
    });

    it('marks an unexpected close as reconnecting and retries with backoff', () => {
        vi.useFakeTimers();
        const states: ConnectionState[] = [];
        const service = newService(states);

        service.connect();
        FakeWebSocket.instances[0]!.open();
        FakeWebSocket.instances[0]!.closeFromServer();

        expect(latest(states)).toEqual({ status: 'reconnecting', error: 'Disconnected. Retrying...' });
        expect(FakeWebSocket.instances).toHaveLength(1);

        vi.advanceTimersByTime(2000);
        expect(FakeWebSocket.instances).toHaveLength(2);

        service.disconnect();
    });

    it('marks an intentional disconnect as closed without scheduling a retry', () => {
        vi.useFakeTimers();
        const states: ConnectionState[] = [];
        const service = newService(states);

        service.connect();
        FakeWebSocket.instances[0]!.open();
        service.disconnect();

        expect(latest(states)).toEqual({ status: 'closed', error: null });
        vi.advanceTimersByTime(60_000);
        expect(FakeWebSocket.instances).toHaveLength(1);
    });

    it('bridges service transitions into the store and derived isConnected flag', () => {
        const service = new MarketDataService({
            streamUrl: 'wss://test.invalid/stream',
            onConnectionStateChange: (next) => useMarketStore.getState().setConnectionState(next),
        });

        service.connect();
        expect(useMarketStore.getState().connectionStatus).toBe('connecting');
        expect(selectIsConnected(useMarketStore.getState())).toBe(false);

        FakeWebSocket.instances[0]!.open();
        expect(useMarketStore.getState().connectionStatus).toBe('open');
        expect(selectIsConnected(useMarketStore.getState())).toBe(true);

        service.disconnect();
        expect(selectIsConnected(useMarketStore.getState())).toBe(false);
    });
});
