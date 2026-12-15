import path from 'node:path';

export const PLATFORM_TYPES_FILE_NAME = path.resolve('/__digua__/platform-types.d.ts');

export const PLATFORM_TYPES_TEXT = `
interface EventTarget {
  addEventListener(type: string, listener: any, options?: any): void;
  removeEventListener(type: string, listener: any, options?: any): void;
  dispatchEvent(event: any): boolean;
}
declare class Event { constructor(type: string, init?: any); }
declare class CustomEvent extends Event { constructor(type: string, init?: any); }
interface Storage {
  readonly length: number;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
  key(index: number): string | null;
}
interface IDBFactory { open(name: string, version?: number): any; deleteDatabase(name: string): any; }
interface CacheStorage { open(cacheName: string): any; match(request: any, options?: any): any; delete(cacheName: string): any; keys(): any; }
interface ServiceWorkerContainer extends EventTarget { register(scriptURL: any, options?: any): any; }
interface Navigator { readonly onLine: boolean; readonly serviceWorker: ServiceWorkerContainer; }
interface Document extends EventTarget {}
interface Window extends EventTarget {
  readonly localStorage: Storage;
  readonly sessionStorage: Storage;
  readonly navigator: Navigator;
  readonly indexedDB: IDBFactory;
  readonly caches: CacheStorage;
  readonly document: Document;
  ononline: any;
  onoffline: any;
}
declare class BroadcastChannel implements EventTarget {
  constructor(name: string);
  postMessage(message: any): void;
  addEventListener(type: string, listener: any, options?: any): void;
  removeEventListener(type: string, listener: any, options?: any): void;
  dispatchEvent(event: any): boolean;
}
declare var window: Window;
declare var self: Window;
declare var globalThis: Window;
declare var document: Document;
declare var navigator: Navigator;
declare var localStorage: Storage;
declare var sessionStorage: Storage;
declare var indexedDB: IDBFactory;
declare var caches: CacheStorage;
declare function setInterval(handler: any, timeout?: number, ...args: any[]): number;
`;
