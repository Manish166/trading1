import { useMarketStore } from '../store/useMarketStore';
import { TradingStreamEngine } from '../ws/TradingStreamEngine';

/**
 * Composition root for the app: constructs services once, before React mounts,
 * and wires transport events into the UI store at a single, visible location.
 */
export class AppServices {
    private static instance: AppServices | null = null;

    // Core services
    public streamEngine!: TradingStreamEngine;

    private constructor() { }

    /**
     * Initializes the core system dependencies sequentially.
     * This is triggered once at application launch.
     */
    public static initialize(config: { wsUrl: string }): AppServices {
        if (this.instance) {
            console.warn('AppServices already initialized. Returning existing instance.');
            return this.instance;
        }

        const services = new AppServices();

        // 1. Spin up the trading stream engine with the supplied configuration
        services.streamEngine = new TradingStreamEngine({
            streamUrl: config.wsUrl,
            // The only bridge between the transport and UI state. Runtime updates
            // flow service -> store -> components; this class is not in the hot path.
            onConnectionStateChange: (connectionState) => {
                useMarketStore.getState().setConnectionState(connectionState);
            },
        });

        this.instance = services;
        return services;
    }

    /**
     * Safely retrieves the active service instance across the system
     */
    public static get(): AppServices {
        if (!this.instance) {
            throw new Error('AppServices has not been initialized. Call initialize() first.');
        }
        return this.instance;
    }

    /**
     * Tears down active streams during shutdowns or user logout actions
     */
    public static teardown(): void {
        if (this.instance) {
            this.instance.streamEngine.shutdown();
            this.instance = null;
            console.log('AppServices destroyed cleanly.');
        }
    }
}

// // Reusable short-hand export macros for clean code ergonomics
export const getStreamEngine = () => AppServices.get().streamEngine;
