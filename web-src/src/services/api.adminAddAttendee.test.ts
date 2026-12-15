import { getApiHost, getCurrentEnvironment } from '../config/constants'
import { apiService } from './api'
import { apiCache } from './cacheUtils'
import { safeFetch } from './requestHelpers'

jest.mock('./requestHelpers', () => ({
  ...jest.requireActual('./requestHelpers'),
  safeFetch: jest.fn(),
}))

const mockFetch = jest.mocked(safeFetch)

describe('admin attendee registration', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    apiService.setAuthHeaders('test-token')
    apiService.setGroupId('test-group')
  })

  afterEach(() => {
    apiService.setGroupId(null)
    jest.restoreAllMocks()
  })

  it('posts the configured fields to the ESP admin route and returns the server capacity change', async () => {
    const payload = { email: 'attendee@example.test', interests: ['design', 'events'] }
    const confirmed = {
      attendeeId: 'attendee-1', registrationStatus: 'registered', capacityIncreased: true,
      attendeeLimit: 11, previousAttendeeLimit: 10, attendeeCount: 11,
    }
    mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(confirmed), { status: 201 }))
    const invalidate = jest.spyOn(apiCache, 'invalidate')

    await expect(apiService.addAttendeeByAdmin('event 1', payload)).resolves.toEqual(confirmed)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockFetch).toHaveBeenCalledWith(
      `${getApiHost('esp', getCurrentEnvironment())}/v1/admin/events/event%201/attendees`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-adobe-esp-group-id': 'test-group' }),
        body: JSON.stringify(payload),
      })
    )
    expect(invalidate).toHaveBeenCalledWith('event 1')
    expect(invalidate).toHaveBeenCalledWith('getEventsList')
  })

  it.each([
    [403, 'CapacityIncreaseNotAllowed'],
    [409, 'AttendeeAlreadyRegistered'],
    [404, 'EventNotFound'],
  ])('preserves the ESP %i error without retrying the write', async (status, code) => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ code }), { status }))
    const invalidate = jest.spyOn(apiCache, 'invalidate')

    await expect(apiService.addAttendeeByAdmin('event-1', { email: 'attendee@example.test' }))
      .resolves.toEqual({ status, error: { code } })
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('does not report success when the endpoint returns no registration confirmation', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    await expect(apiService.addAttendeeByAdmin('event-1', { email: 'attendee@example.test' }))
      .resolves.toMatchObject({ status: 'Unexpected Response' })
  })
})
