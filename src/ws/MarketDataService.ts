import { type ConnectionState } from '../core/connection';
import { type TradeTick } from '@store/useMarketStore';

export interface WebSocketConfig {
    streamUrl: string;
    onConnectionStateChange?: (state: ConnectionState) => void;
}

export class MarketDataService {
    // Private connection management properties
    private ws: WebSocket | null = null;
    private config: WebSocketConfig;
    private activeStreams = new Set<string>();

    // Reconnection properties
    private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    private readonly initialDelay = 2000;
    private readonly maxDelay = 30000;
    private currentDelay = 2000;

    // Connection state is owned here (transport) and published to whoever is listening.
    private connectionState: ConnectionState = { status: 'connecting', error: null };
    private hasReportedConnectionState = false;
    private isIntentionalClose = false;

    // Simple temporary callback hook to inspect the raw data packets
    public onRawTick?: (symbol: string, tick: TradeTick) => void;

    constructor(config: WebSocketConfig) {
        this.config = config;
    }

    private reportConnectionState(patch: Partial<ConnectionState>): void {
        this.connectionState = { ...this.connectionState, ...patch };
        this.config.onConnectionStateChange?.({ ...this.connectionState });
    }

    public connect(): void {
        if (this.ws) return;
        this.isIntentionalClose = false;

        // Initial boot (or a fresh start after teardown) starts as "connecting".
        // A retry keeps its "reconnecting" status until the socket actually opens.
        if (!this.hasReportedConnectionState || this.connectionState.status === 'closed') {
            this.reportConnectionState({ status: 'connecting', error: null });
        }
        this.hasReportedConnectionState = true;

        console.log(`🌐 Connecting to: ${this.config.streamUrl}`);
        this.ws = new WebSocket(this.config.streamUrl);

        // Bind event hooks to class methods (arrow functions preserve 'this' context)
        this.ws.onopen = () => this.handleOpen();
        this.ws.onmessage = (event) => this.handleMessage(event);
        this.ws.onerror = (error) => this.handleError(error);
        this.ws.onclose = () => this.handleClose();
    }

    private handleOpen(): void {
        console.log('⚡ WebSocket Transport Tunnel Established.');
        this.currentDelay = this.initialDelay; // Reset connection backoff delay
        this.reportConnectionState({ status: 'open', error: null });
        this.resubscribeActiveChannels();
    }

    private handleMessage(event: MessageEvent): void {
        try {
            const envelope = JSON.parse(event.data);

            // Server warnings/errors must not be swallowed by the tick filter below.
            if (envelope.code !== undefined || envelope.error !== undefined || envelope.msg !== undefined) {
                const detail = envelope.msg ?? envelope.error ?? envelope.code;
                console.warn('Binance Warning:', detail);
                this.reportConnectionState({ error: `Server Warning: ${detail}` });
                return;
            }

            // Filter out incoming server confirmations
            if (!envelope.data || !envelope.stream) return;

            const incomingSymbol = envelope.stream.split('@')[0].toUpperCase();
            const raw = envelope.data;

            const parsedTick: TradeTick = {
                id: raw.t,
                price: Number.parseFloat(raw.p),
                quantity: Number.parseFloat(raw.q),
                isSell: raw.m,
                timestamp: raw.T,
            };

            // Fire the testing callback if a subscriber is attached
            if (this.onRawTick) {
                this.onRawTick(incomingSymbol, parsedTick);
            }
        } catch (e) {
            console.error('Error parsing incoming network packet:', e);
        }
    }

    private handleError(error: Event): void {
        console.error('WebSocket transport layer error event detected:', error);
        this.reportConnectionState({ error: 'Network connection error.' });
    }

    private handleClose(): void {
        this.ws = null;

        if (this.isIntentionalClose) {
            this.reportConnectionState({ status: 'closed', error: null });
            return;
        }

        this.reportConnectionState({ status: 'reconnecting', error: 'Disconnected. Retrying...' });
        console.warn(`WebSocket disconnected. Retrying in ${this.currentDelay}ms...`);
        this.reconnectTimeout = setTimeout(() => {
            this.currentDelay = Math.min(this.currentDelay * 2, this.maxDelay);
            this.connect();
        }, this.currentDelay);
    }

    /**
     * Updates streaming subscriptions dynamically on the fly
     */
    public updateWatchedSymbols(symbols: string[]): void {
        const nextStreams = symbols.map(s => s.toLowerCase());

        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            // Buffer them up if the connection isn't fully alive yet
            this.activeStreams = new Set(nextStreams);
            return;
        }

        const toSubscribe = nextStreams.filter(s => !this.activeStreams.has(s));
        const toUnsubscribe = Array.from(this.activeStreams).filter(s => !nextStreams.includes(s));

        if (toSubscribe.length > 0) {
            this.ws.send(JSON.stringify({
                method: 'SUBSCRIBE',
                params: toSubscribe.map(s => `${s}@aggTrade`),
                id: Date.now(),
            }));
        }

        if (toUnsubscribe.length > 0) {
            this.ws.send(JSON.stringify({
                method: 'UNSUBSCRIBE',
                params: toUnsubscribe.map(s => `${s}@aggTrade`),
                id: Date.now(),
            }));
        }

        this.activeStreams = new Set(nextStreams);
    }

    private resubscribeActiveChannels(): void {
        console.log('Resubscribing to active channels:', Array.from(this.activeStreams));
        if (this.activeStreams.size === 0 || !this.ws) return;

        // Turn combined property frame matching on
        this.ws.send(JSON.stringify({
            method: "SET_PROPERTY",
            id: 2,
            params: ["combined", true]
        }));

        const params = Array.from(this.activeStreams).map(s => `${s}@aggTrade`);
        this.ws.send(JSON.stringify({
            method: "SUBSCRIBE",
            params,
            id: 1
        }));
    }

    /**
     * Explicitly closes connections and tears down memory timeouts
     */
    public disconnect(): void {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
        this.isIntentionalClose = true;
        if (this.ws) {
            this.ws.onclose = null; // Detach hook to prevent trigger reconnect loop loops
            this.ws.close();
            this.ws = null;
        }
        this.reportConnectionState({ status: 'closed', error: null });
        console.log('🛑 WebSocket connection terminated cleanly.');
    }
}
