/**
 * Deterministic web providers registered on the real `ctx.web` service.
 *
 * The real `dsh-tool-web` tools and the real `dsh-web` selection/readiness code
 * run unchanged; only the network providers behind them are replaced.
 */

export interface WebSearchRequestShape {
  query: string
  maxResults?: number
  llmProvider?: string
}

export interface WebSearchResultShape {
  content?: string
  sources: { url: string; title?: string; snippet?: string }[]
  truncated: boolean
}

export interface WebFetchRequestShape {
  url: string
}

export interface WebFetchResultShape {
  url: string
  statusCode: number
  body: { kind: 'html' | 'text'; content: string }
  truncated: boolean
}

interface WebProviderInfoShape {
  id: string
  title?: string
}

/** The subset of `ctx.web` used by `DshAgentRuntime` and the fake providers. */
export interface WebServicePort {
  listProviders(): {
    search: readonly WebProviderInfoShape[]
    fetch: readonly WebProviderInfoShape[]
  }
  searchReady(provider?: string): Promise<boolean>
  fetchReady(provider?: string): Promise<boolean>
  registerSearchProvider(provider: {
    id: string
    title?: string
    available(): boolean
    ready?(llmProvider: string | undefined): Promise<boolean>
    search(request: WebSearchRequestShape, signal?: AbortSignal): Promise<WebSearchResultShape>
  }): () => void
  registerFetchProvider(provider: {
    id: string
    title?: string
    available(): boolean
    ready?(llmProvider: string | undefined): Promise<boolean>
    fetch(request: WebFetchRequestShape, signal?: AbortSignal): Promise<WebFetchResultShape>
  }): () => void
}

export type SearchHandler = (
  request: WebSearchRequestShape,
  signal?: AbortSignal,
) => Promise<WebSearchResultShape> | WebSearchResultShape

export type FetchHandler = (
  request: WebFetchRequestShape,
  signal?: AbortSignal,
) => Promise<WebFetchResultShape> | WebFetchResultShape

export interface FakeWebOptions {
  search?: SearchHandler
  fetch?: FetchHandler
  searchReady?: boolean
  fetchReady?: boolean
  available?: boolean
}

export interface FakeWebDouble {
  readonly searchCalls: WebSearchRequestShape[]
  readonly fetchCalls: WebFetchRequestShape[]
  setReady(readiness: { search?: boolean; fetch?: boolean }): void
  setAvailable(available: boolean): void
  setSearch(handler: SearchHandler): void
  setFetch(handler: FetchHandler): void
  /** Remove both providers, as a deployment without registered web providers. */
  dispose(): void
}

const defaultSearch: SearchHandler = (request) => ({
  content: `SEARCH_RESULT_MARK:${request.query}`,
  sources: [
    {
      url: 'https://example.test/source-a',
      title: '来源A',
      snippet: 'SEARCH_SNIPPET_MARK',
    },
  ],
  truncated: false,
})

const defaultFetch: FetchHandler = (request) => ({
  url: request.url,
  statusCode: 200,
  body: { kind: 'text', content: `FETCH_RESULT_MARK:${request.url}\nerror is just a word here` },
  truncated: false,
})

/** Register one deterministic search and one deterministic fetch provider. */
export function installFakeWeb(
  ctx: unknown,
  options: FakeWebOptions = {},
): FakeWebDouble {
  const web = (ctx as { web: WebServicePort }).web
  const searchCalls: WebSearchRequestShape[] = []
  const fetchCalls: WebFetchRequestShape[] = []
  const search = {
    ready: options.searchReady ?? true,
    available: options.available ?? true,
    handler: options.search ?? defaultSearch,
  }
  const fetch = {
    ready: options.fetchReady ?? true,
    available: options.available ?? true,
    handler: options.fetch ?? defaultFetch,
  }

  const disposeSearch = web.registerSearchProvider({
    id: 'fake-search',
    title: 'Deterministic search double',
    available: () => search.available,
    ready: async () => search.ready,
    search: async (request, signal) => {
      searchCalls.push(request)
      return await search.handler(request, signal)
    },
  })

  const disposeFetch = web.registerFetchProvider({
    id: 'fake-fetch',
    title: 'Deterministic fetch double',
    available: () => fetch.available,
    ready: async () => fetch.ready,
    fetch: async (request, signal) => {
      fetchCalls.push(request)
      return await fetch.handler(request, signal)
    },
  })

  let disposed = false
  return {
    searchCalls,
    fetchCalls,
    setReady(readiness) {
      if (readiness.search !== undefined) search.ready = readiness.search
      if (readiness.fetch !== undefined) fetch.ready = readiness.fetch
    },
    setAvailable(value) {
      search.available = value
      fetch.available = value
    },
    setSearch(handler) {
      search.handler = handler
    },
    setFetch(handler) {
      fetch.handler = handler
    },
    dispose() {
      if (disposed) return
      disposed = true
      disposeSearch()
      disposeFetch()
    },
  }
}
