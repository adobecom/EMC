/*
* <license header>
*/

import { apiService } from './api'
import { safeFetch } from './requestHelpers'
import { getApiHost, getCurrentEnvironment } from '../config/constants'

jest.mock('./requestHelpers', () => ({
  ...jest.requireActual('./requestHelpers'),
  safeFetch: jest.fn(),
}))

const mockFetch = jest.mocked(safeFetch)

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

describe('event publication', () => {
  const event = { eventId: 'event-1', published: false, modificationTime: 10 }
  const savedEvent = { ...event, modificationTime: 20 }
  const espHost = getApiHost('esp', getCurrentEnvironment())

  beforeEach(() => {
    mockFetch.mockReset()
    apiService.setAuthHeaders('test-token')
    apiService.setGroupId('test-group')
  })

  afterEach(() => {
    jest.restoreAllMocks()
    apiService.setGroupId(null)
  })

  it.each([
    ['publish', true, 'live'],
    ['unpublish', false, 'draft'],
  ] as const)('calls the ESP %s action after the legacy update', async (action, published, state) => {
    mockFetch
      .mockResolvedValueOnce(respond({ ...savedEvent, published }))
      .mockResolvedValueOnce(respond({ eventId: event.eventId, state }))

    const result = action === 'publish'
      ? await apiService.publishEvent(event.eventId, event)
      : await apiService.unpublishEvent(event.eventId, event)

    expect(mockFetch).toHaveBeenCalledTimes(2)
    expect(mockFetch).toHaveBeenNthCalledWith(1, expect.stringContaining('/v1/events/event-1'),
      expect.objectContaining({ method: 'PUT', body: expect.any(String) }))
    expect(JSON.parse(String(mockFetch.mock.calls[0][1]?.body))).toMatchObject({
      published, liveUpdate: true, forceSpWrite: false,
    })
    expect(mockFetch).toHaveBeenNthCalledWith(2, `${espHost}/v1/events/event-1/actions/${action}`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-adobe-esp-group-id': 'test-group' }),
      }))
    expect(mockFetch.mock.calls[1][1]).not.toHaveProperty('body')
    expect(result).toEqual({ ...savedEvent, published, state })
  })

  it('does not publish when the legacy update fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch.mockResolvedValueOnce(respond({ message: 'Conflict' }, 409))

    expect(await apiService.publishEvent(event.eventId, event)).toMatchObject({ status: 409 })
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it.each(['publish', 'unpublish'] as const)('surfaces a failed %s action', async action => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch
      .mockResolvedValueOnce(respond(savedEvent))
      .mockResolvedValueOnce(respond({ message: 'State conflict' }, 409))

    const result = action === 'publish'
      ? await apiService.publishEvent(event.eventId, event)
      : await apiService.unpublishEvent(event.eventId, event)

    expect(result).toMatchObject({ status: 409, error: { message: 'State conflict' } })
  })
})
