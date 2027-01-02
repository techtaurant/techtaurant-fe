// 테스트에서만 가져온다. Jest의 jsdom에는 EventSource가 없어, 브라우저와 서버가 하는 일을 테스트가 직접 일으킨다.
export class FakeEventSource extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static created: FakeEventSource[] = [];

  static install() {
    FakeEventSource.created = [];
    globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;
  }

  static get active() {
    return FakeEventSource.created.filter(({ readyState }) => readyState !== FakeEventSource.CLOSED);
  }

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSED = 2;
  readonly url: string;
  readonly withCredentials: boolean;
  readyState: number = FakeEventSource.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(url: string | URL, { withCredentials = false }: EventSourceInit = {}) {
    super();
    this.url = String(url);
    this.withCredentials = withCredentials;
    FakeEventSource.created.push(this);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  accept() {
    this.readyState = FakeEventSource.OPEN;
    const event = new Event('open');
    this.onopen?.(event);
    this.dispatchEvent(event);
  }

  // 브라우저와 달리 닫힌 뒤에도 전한다. 리스너를 지우지 않은 코드가 테스트에서 드러나게 하려는 것이다.
  receive(eventName: string, data: unknown) {
    const event = new MessageEvent(eventName, { data: JSON.stringify(data) });
    if (eventName === 'message') this.onmessage?.(event);
    this.dispatchEvent(event);
  }

  // 서버가 거절하면 브라우저는 다시 연결하지 않는다.
  reject() {
    this.fail(FakeEventSource.CLOSED);
  }

  // 네트워크가 끊기면 브라우저가 같은 객체로 다시 연결한다. 다시 연결된 것은 accept로 알린다.
  loseNetwork() {
    this.fail(FakeEventSource.CONNECTING);
  }

  private fail(readyState: number) {
    this.readyState = readyState;
    const event = new Event('error');
    this.onerror?.(event);
    this.dispatchEvent(event);
  }
}
