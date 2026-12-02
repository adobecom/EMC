/*
* <license header>
*/

import { useEventFormSave } from './useEventFormSave'
import { apiService, cachedApi } from '../services/api'
import { configService } from '../services/configService'

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useCallback: (callback: unknown) => callback,
}))
jest.mock('../contexts/EventFormContext', () => ({
  useEventFormContext: () => mockContext,
}))
jest.mock('../services/api', () => ({
  apiService: { updateEventExternal: jest.fn(), createEventExternal: jest.fn() },
  cachedApi: { getEventFull: jest.fn(), publishEvent: jest.fn(), invalidateCache: jest.fn() },
}))
jest.mock('../services/configService', () => ({
  configService: { getSeriesTemplates: jest.fn() },
}))

const savedEvent = { eventId: 'event-1', published: false, modificationTime: 20 }
const refreshedEvent = { ...savedEvent, modificationTime: 30 }
const publishedEvent = { ...refreshedEvent, published: true, state: 'live' }
const mockAfterSave = jest.fn()
const mockContext = {
  formData: { name: 'Test Event', eventType: 'in-person' },
  eventId: 'event-1' as string | null,
  seriesId: 'series-1',
  locale: 'en-US',
  isEditMode: true,
  isPublished: false,
  saveStatus: 'idle',
  eventDataResp: savedEvent,
  state: { saveError: null },
  getRegisteredComponents: () => [{ id: 'venue', callbacks: { onAfterSave: mockAfterSave } }],
  setEventId: jest.fn(),
  setEventResponse: jest.fn(),
  setSaveStatus: jest.fn(),
  setSaveError: jest.fn(),
  clearStorage: jest.fn(),
}

describe('event form publication', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockContext.isEditMode = true
    mockContext.eventId = savedEvent.eventId
    mockContext.eventDataResp = savedEvent
    mockAfterSave.mockReset().mockResolvedValue(undefined)
    jest.mocked(configService.getSeriesTemplates).mockResolvedValue({ data: [] })
    jest.mocked(apiService.updateEventExternal).mockResolvedValue(savedEvent)
    jest.mocked(apiService.createEventExternal).mockResolvedValue(savedEvent)
    jest.mocked(cachedApi.getEventFull).mockResolvedValue(refreshedEvent)
    jest.mocked(cachedApi.publishEvent).mockResolvedValue(publishedEvent)
  })

  it.each([true, false])('publishes after saving children in edit mode %s', async isEditMode => {
    mockContext.isEditMode = isEditMode
    mockContext.eventId = isEditMode ? savedEvent.eventId : null
    const onSuccess = jest.fn()

    const result = await useEventFormSave().publishEvent({ onSuccess })

    expect(cachedApi.publishEvent).toHaveBeenCalledWith(savedEvent.eventId, refreshedEvent)
    expect(mockAfterSave.mock.invocationCallOrder[0])
      .toBeLessThan(jest.mocked(cachedApi.publishEvent).mock.invocationCallOrder[0])
    if (isEditMode) {
      expect(apiService.updateEventExternal).toHaveBeenCalledWith(
        savedEvent.eventId,
        expect.objectContaining({ published: false }),
        { forceSpWrite: false, liveUpdate: false }
      )
    }
    expect(cachedApi.invalidateCache).toHaveBeenCalledWith(savedEvent.eventId)
    expect(result).toMatchObject({ success: true, response: publishedEvent })
    expect(mockContext.setEventResponse).toHaveBeenLastCalledWith(publishedEvent)
    expect(onSuccess).toHaveBeenCalledWith(savedEvent.eventId, publishedEvent)
  })

  it('does not publish an ordinary save', async () => {
    mockContext.eventDataResp = { ...savedEvent, published: true }
    expect(await useEventFormSave().saveDraft()).toMatchObject({ success: true })
    expect(apiService.updateEventExternal).toHaveBeenCalledWith(
      savedEvent.eventId,
      expect.objectContaining({ published: true }),
      { forceSpWrite: false, liveUpdate: false }
    )
    expect(cachedApi.publishEvent).not.toHaveBeenCalled()
  })

  it('does not report success or clear the draft when publication fails', async () => {
    jest.mocked(cachedApi.publishEvent).mockResolvedValue({ status: 409, error: { message: 'State conflict' } })
    const onSuccess = jest.fn()

    expect(await useEventFormSave().publishEvent({ onSuccess }))
      .toMatchObject({ success: false, error: 'State conflict' })
    expect(onSuccess).not.toHaveBeenCalled()
    expect(mockContext.clearStorage).not.toHaveBeenCalled()
  })

  it('does not publish a stale event when refreshing after child saves fails', async () => {
    jest.mocked(cachedApi.getEventFull).mockResolvedValue({ status: 503, error: 'Refresh failed' })

    expect(await useEventFormSave().publishEvent())
      .toMatchObject({ success: false, error: 'Refresh failed' })
    expect(cachedApi.publishEvent).not.toHaveBeenCalled()
    expect(mockContext.clearStorage).not.toHaveBeenCalled()
  })

  it('does not publish if a child save fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    mockAfterSave.mockRejectedValueOnce(new Error('Venue save failed'))

    expect(await useEventFormSave().publishEvent())
      .toMatchObject({ success: false, error: 'Venue save failed' })
    expect(cachedApi.publishEvent).not.toHaveBeenCalled()
    jest.restoreAllMocks()
  })
})
