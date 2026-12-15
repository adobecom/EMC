/* 
* <license header>
*/

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { SegmentedControl, SegmentedControlItem } from '@react-spectrum/s2'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import type { EventApiResponse } from '../../types/domain'
import type { Attendee, AttendeeColumnConfig, RegistrationStatus } from '../../types/attendee'
import type { Campaign, CampaignFormData, CampaignCreatePayload, CampaignUpdatePayload, CampaignListResponse } from '../../types/campaign'
import type { RsvpToken, RsvpTokenCreatePayload, RsvpTokenUpdatePayload } from '../../types/rsvpToken'
import { calculateAttendeeStats } from '../../types/attendee'
import { apiService, cachedApi } from '../../services/api'
import { useRsvpConfig } from '../../hooks/useRsvpConfig'
import { PREVIEW_MANAGER_EVENT, useAttendeeDashboardAccess } from '../../hooks/useAttendeeDashboardAccess'
import { IMS } from '../../types'
import { BlurredLoadingOverlay } from '../../components/shared'
import { useApi, useToast as useToastContext } from '../../contexts'
import { EventInfoComponent } from './EventInfoComponent'
import { EventSelectorComponent } from './EventSelectorComponent'
import { RegistrationsTab } from './RegistrationsTab'
import { CampaignsTab } from './CampaignsTab'
import { SessionsTab } from './SessionsTab'
import { GuestRsvpUrlsTab } from './GuestRsvpUrlsTab'
import { getAdditionalAttendeeFields, getAttendeeListState, getRsvpStatusBlockReason, prepareMockAttendee, RSVP_STATUS_LABELS } from './mockAttendeeManagement'
import type { AddAttendeeError, AddAttendeeInput, AttendeeLoadResult } from './mockAttendeeManagement'

interface RegistrationsProps {
  ims: IMS
}

export const Registrations: React.FC<RegistrationsProps> = () => {
  const access = useAttendeeDashboardAccess()
  if (access.isLoading) return null
  if (!access.canViewDashboard) {
    return <p role="alert">You do not have access to the attendee dashboard.</p>
  }
  return (
    <EventRegistrations
      key={`${access.groupId}:${access.groupVersion}`}
      managerEventId={access.managerEventId}
      canManageAttendees={access.canManageAttendees}
      canAddAttendeesLive={access.canAddAttendeesLive}
    />
  )
}

const EMPTY_ATTENDEES: Attendee[] = []

function EventRegistrations({ managerEventId, canManageAttendees, canAddAttendeesLive }: {
  managerEventId?: string
  canManageAttendees: boolean
  canAddAttendeesLive: boolean
}) {
  const { eventId: paramEventId } = useParams<{ eventId: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const liveApi = useApi()
  const toast = useToastContext()
  const requestedEventId = paramEventId || searchParams.get('eventId')

  // State
  const [events, setEvents] = useState<EventApiResponse[]>([])
  const [attendeeResult, setAttendeeResult] = useState<AttendeeLoadResult>()
  const [attendeeRefresh, setAttendeeRefresh] = useState<{ eventId: string; version: number }>()
  const [mockAttendees, setMockAttendees] = useState(new Map<string, Attendee[]>())
  const [mockFallbackAttendees, setMockFallbackAttendees] = useState(new Map<string, Attendee[]>())
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [rsvpTokens, setRsvpTokens] = useState<RsvpToken[]>([])
  const [selectedTab, setSelectedTab] = useState<string>('registrations')

  const [isLoadingEvents, setIsLoadingEvents] = useState(true)
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState(false)
  const [isLoadingRsvpTokens, setIsLoadingRsvpTokens] = useState(false)
  const [eventsError, setEventsError] = useState<string>()

  const selectedEvent = (requestedEventId ? events.find(event => event.eventId === requestedEventId) : events[0]) ?? null
  const selectedEventId = selectedEvent?.eventId || ''
  const attendeeRefreshVersion = attendeeRefresh?.eventId === selectedEventId ? attendeeRefresh.version : undefined
  const { loadedAttendees, isLoadingAttendees, hasAttendeeLoadError, isUsingMockAttendeesFallback, canEditRegistrations } =
    getAttendeeListState(selectedEventId, attendeeResult, canManageAttendees)
  const previewEdits = canEditRegistrations ? mockAttendees.get(selectedEventId) : undefined
  const attendees = isUsingMockAttendeesFallback
    ? mockFallbackAttendees.get(selectedEventId) ?? EMPTY_ATTENDEES
    : previewEdits ?? loadedAttendees ?? EMPTY_ATTENDEES

  const { columnConfig, rawConfig, isLoading: isLoadingConfig } = useRsvpConfig(selectedEvent?.eventId, selectedEvent?.cloudType)
  const additionalFields = useMemo(
    () => getAdditionalAttendeeFields(rawConfig, selectedEvent?.rsvpFormFields?.visible),
    [rawConfig, selectedEvent]
  )

  const hasCampaigns = campaigns.length > 0

  const effectiveColumnConfig = useMemo<AttendeeColumnConfig[]>(() => {
    if (!hasCampaigns) return columnConfig

    const campaignColumn: AttendeeColumnConfig = {
      key: 'campaignId',
      label: 'Campaign ID',
      type: 'text',
      fallback: '-',
      width: 130,
      sortable: true,
      isSticky: true
    }

    // Keep Registered Date (creationTime) immediately before RSVP Status / Checked In,
    // with Campaign ID directly before Registered Date when campaigns exist.
    const creationCol = columnConfig.find(c => c.key === 'creationTime')
    const withoutCreation = columnConfig.filter(c => c.key !== 'creationTime')
    const leading = withoutCreation.filter(c => !c.isSticky)
    const stickyTail = withoutCreation.filter(c => c.isSticky)

    return [
      ...leading,
      campaignColumn,
      ...(creationCol ? [creationCol] : []),
      ...stickyTail
    ]
  }, [columnConfig, hasCampaigns])

  // ---- Data loading ----

  useEffect(() => {
    let active = true
    const loadEvents = async () => {
      try {
        if (managerEventId) {
          const event = await apiService.getEventExternal(managerEventId)
          if (!active) return
          if ('error' in event || event.eventId !== managerEventId) {
            console.error('Failed to load the assigned attendee management event:', event)
            setEventsError('Could not load the event assigned to you.')
            return
          }
          setEvents([event])
        } else {
          const eventsData = await cachedApi.getEventsList()
          if (active) setEvents(eventsData)
        }
      } catch (err) {
        if (active) {
          console.error('Failed to load events:', err)
          setEventsError('Could not load events.')
        }
      } finally {
        if (active) setIsLoadingEvents(false)
      }
    }

    loadEvents()
    return () => { active = false }
  }, [managerEventId])

  useEffect(() => {
    if (!selectedEventId) return
    let active = true
    setAttendeeResult(undefined)
    const loadAttendees = async () => {
      try {
        const result = await apiService.getAllEventAttendees(selectedEventId)
        if (!active) return

        if ('error' in result) {
          console.error('Failed to load attendees:', result)
          setAttendeeResult({ eventId: selectedEventId })
          return
        }

        setAttendeeResult({
          eventId: selectedEventId,
          attendees: result.map(a => ({ ...a, eventId: selectedEventId }))
        })
      } catch (err) {
        if (active) {
          console.error('Failed to load attendees:', err)
          setAttendeeResult({ eventId: selectedEventId })
        }
      }
    }

    loadAttendees()
    return () => { active = false }
  }, [selectedEventId, attendeeRefreshVersion])

  const loadCampaigns = useCallback(async () => {
    if (!selectedEventId || managerEventId) {
      setCampaigns([])
      return
    }

    setIsLoadingCampaigns(true)
    setCampaigns([])
    try {
      const result = await apiService.getEventCampaigns(selectedEventId) as CampaignListResponse
      if ('error' in result) {
        console.error('Failed to load campaigns:', result)
        setCampaigns([])
        return
      }
      setCampaigns(result.campaigns || [])
    } catch (err) {
      console.error('Failed to load campaigns:', err)
      setCampaigns([])
    } finally {
      setIsLoadingCampaigns(false)
    }
  }, [selectedEventId, managerEventId])

  useEffect(() => {
    loadCampaigns()
  }, [loadCampaigns])

  // ESP never returns a composed URL for an RSVP token — only the raw
  // token — so the shareable link is built client-side from the event's
  // published detail page, mirroring EventForm's/EventsDashboard's existing
  // preview-URL composition off event.detailPagePath.
  const composeRsvpTokenUrl = useCallback((token: RsvpToken): RsvpToken => {
    if (!selectedEvent?.detailPagePath) return token
    try {
      const url = new URL(selectedEvent.detailPagePath)
      url.searchParams.set('rsvpToken', token.token)
      return { ...token, url: url.toString() }
    } catch (err) {
      console.error('Failed to compose RSVP token URL from event detailPagePath:', err)
      return token
    }
  }, [selectedEvent])

  const loadRsvpTokens = useCallback(async () => {
    if (!selectedEventId || managerEventId) {
      setRsvpTokens([])
      return
    }

    setIsLoadingRsvpTokens(true)
    setRsvpTokens([])
    try {
      const result = await apiService.getRsvpTokens(selectedEventId) as RsvpToken[]
      if ('error' in result) {
        console.error('Failed to load RSVP tokens:', result)
        setRsvpTokens([])
        return
      }
      setRsvpTokens((result || []).map(composeRsvpTokenUrl))
    } catch (err) {
      console.error('Failed to load RSVP tokens:', err)
      setRsvpTokens([])
    } finally {
      setIsLoadingRsvpTokens(false)
    }
  }, [selectedEventId, managerEventId, composeRsvpTokenUrl])

  useEffect(() => {
    loadRsvpTokens()
  }, [loadRsvpTokens])

  // ---- Statistics ----

  const stats = useMemo(() => calculateAttendeeStats(attendees), [attendees])

  // ---- Handlers ----

  const handleEventChange = useCallback((eventId: string) => {
    navigate(`/registrations/${eventId}`, { replace: true })
  }, [navigate])

  const setPreviewAttendees = (next: Attendee[]) => {
    const setAttendees = isUsingMockAttendeesFallback ? setMockFallbackAttendees : setMockAttendees
    setAttendees(current => new Map(current).set(selectedEventId, next))
  }

  const capacity = selectedEvent && {
    attendeeLimit: selectedEvent.attendeeLimit,
    allowWaitlisting: selectedEvent.allowWaitlisting,
    waitlistLimit: selectedEventId === PREVIEW_MANAGER_EVENT ? 2 : undefined,
  }

  const getStatusBlockReason = (status: RegistrationStatus) =>
    capacity ? getRsvpStatusBlockReason(status, capacity, stats) : undefined

  const handleStatusChange = (attendeeId: string, status: RegistrationStatus) => {
    if (!canEditRegistrations || !attendees.some(attendee => attendee.attendeeId === attendeeId)) {
      toast.error('This attendee is not available for editing.')
      return
    }
    const reason = getStatusBlockReason(status)
    if (reason) {
      toast.error(reason)
      return
    }
    setPreviewAttendees(attendees.map(attendee => attendee.attendeeId === attendeeId
      ? { ...attendee, registrationStatus: status }
      : attendee))
    toast.success('RSVP status updated in this preview.')
  }

  const getAdditionalFieldValues = (input: AddAttendeeInput) => {
    const extras: AddAttendeeInput['additionalFields'] = {}
    for (const { field } of additionalFields) {
      const value = input.additionalFields[field]
      const trimmed = typeof value === 'string' ? value.trim() : value
      if (trimmed?.length) extras[field] = trimmed
    }
    return extras
  }

  const handleAddAttendeeLive = async (input: AddAttendeeInput): Promise<AddAttendeeError | undefined> => {
    if (!canAddAttendeesLive || !selectedEventId) {
      return { message: 'Attendees cannot be added to this event.' }
    }

    const email = input.email.trim()
    if (!email) return { message: 'Enter an email address.', field: 'email' }
    const firstName = input.firstName.trim()
    const lastName = input.lastName.trim()
    const result = await liveApi.addAttendeeByAdmin(selectedEventId, {
      ...getAdditionalFieldValues(input),
      email,
      ...(firstName && { firstName }),
      ...(lastName && { lastName }),
    })
    const refreshAttendees = () => setAttendeeRefresh(current => ({
      eventId: selectedEventId,
      version: (current?.version ?? 0) + 1,
    }))

    if ('error' in result) {
      if (result.status === 'Network Error' || result.status === 'Unexpected Response'
        || (typeof result.status === 'number' && result.status >= 500)) {
        refreshAttendees()
        return { message: 'Could not confirm the registration. Check the attendee list before trying again.' }
      }
      const error: unknown = result.error
      if (typeof error === 'object' && error !== null && 'code' in error) {
        if (error.code === 'AttendeeAlreadyRegistered') {
          refreshAttendees()
          return { field: 'email', message: 'This attendee is already registered or waitlisted for this event.' }
        }
        if (error.code === 'CapacityIncreaseNotAllowed') {
          return { message: 'This event is full and you don’t have permission to increase its capacity.' }
        }
        if (error.code === 'AdminNotAuthorized') {
          return { message: 'You don’t have permission to add attendees to this event.' }
        }
        if (error.code === 'RsvpValidationError' && 'fieldErrors' in error && Array.isArray(error.fieldErrors)) {
          const fieldErrors = error.fieldErrors.flatMap((item: unknown) =>
            typeof item === 'object' && item !== null && 'field' in item && 'message' in item
              && typeof item.field === 'string' && typeof item.message === 'string'
              ? [{ field: item.field, message: item.message }] : []
          )
          const emailError = fieldErrors.find(item => item.field === 'email')
          if (emailError) return { field: 'email', message: emailError.message }
          if (fieldErrors.length) return { message: fieldErrors.map(item => item.message).join(' ') }
        }
      }
      const message = typeof error === 'string' ? error
        : error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
          ? error.message : 'Could not add the attendee.'
      return { message }
    }

    if (result.capacityIncreased) {
      const { attendeeLimit, previousAttendeeLimit } = result
      setEvents(current => current.map(event => event.eventId === selectedEventId ? { ...event, attendeeLimit } : event))
      toast.success(`Attendee registered. Capacity increased from ${previousAttendeeLimit} to ${attendeeLimit}.`)
    } else {
      toast.success('Attendee registered.')
    }
    refreshAttendees()
    return undefined
  }

  const handleAddAttendee = (input: AddAttendeeInput): AddAttendeeError | undefined => {
    if (!canEditRegistrations || !capacity) {
      return { message: 'Attendees cannot be added to this event.' }
    }

    const result = prepareMockAttendee(input, attendees, capacity, stats)
    if ('error' in result) return result.error

    setPreviewAttendees([{
      ...getAdditionalFieldValues(input),
      ...result.attendee,
      attendeeId: `mock-${crypto.randomUUID()}`,
      eventId: selectedEventId,
      checkedIn: false,
      creationTime: Date.now(),
    }, ...attendees])
    const status = RSVP_STATUS_LABELS[result.attendee.registrationStatus]
    toast.success(`Attendee added as ${status} in this preview.`)
    return undefined
  }

  const onAddAttendee = canAddAttendeesLive ? handleAddAttendeeLive
    : canEditRegistrations ? handleAddAttendee : undefined

  const handleCreateCampaign = useCallback(async (formData: CampaignFormData) => {
    const payload: CampaignCreatePayload = {
      name: formData.name,
      status: formData.status,
      attendeeLimit: formData.attendeeLimit,
    }

    const result = await apiService.createCampaign(selectedEventId, payload as unknown as Record<string, unknown>)

    if ('error' in result) {
      toast.error(`Failed to create campaign: ${result.error}`)
      throw new Error(result.error)
    }

    toast.success('Campaign created')
    await loadCampaigns()
  }, [selectedEventId, loadCampaigns, toast])

  const handleUpdateCampaign = useCallback(async (
    campaignId: string,
    formData: CampaignFormData,
    modificationTime: number
  ) => {
    const payload: CampaignUpdatePayload = {
      name: formData.name,
      status: formData.status,
      modificationTime,
    }

    const result = await apiService.updateCampaign(
      selectedEventId,
      campaignId,
      payload as unknown as Record<string, unknown>
    )

    if ('error' in result) {
      const is409 = (result as any).status === 409
      if (is409) {
        toast.error('Campaign was modified by someone else. Please refresh and try again.')
        await loadCampaigns()
      } else {
        toast.error(`Failed to update campaign: ${result.error}`)
      }
      throw new Error(result.error)
    }

    toast.success('Campaign updated')
    await loadCampaigns()
  }, [selectedEventId, loadCampaigns, toast])

  const handleDeleteCampaign = useCallback(async (campaignId: string) => {
    const result = await apiService.deleteCampaign(selectedEventId, campaignId)

    if ('error' in result) {
      toast.error(`Failed to delete campaign: ${result.error}`)
      throw new Error(result.error)
    }

    toast.success('Campaign deleted')
    await loadCampaigns()
  }, [selectedEventId, loadCampaigns, toast])

  const handleGenerateRsvpToken = useCallback(async (label?: string) => {
    const payload: RsvpTokenCreatePayload = { label: label?.trim() || undefined }
    const result = await apiService.generateRsvpToken(selectedEventId, payload)

    if ('error' in result) {
      toast.error(`Failed to generate guest RSVP link: ${result.error}`)
      throw new Error(result.error)
    }

    toast.success('Guest RSVP link generated')
    await loadRsvpTokens()
  }, [selectedEventId, loadRsvpTokens, toast])

  const handleExtendRsvpToken = useCallback(async (token: string, expiresInDays: number, label: string) => {
    const payload: RsvpTokenUpdatePayload = { expiresInDays, label: label.trim() }
    const result = await apiService.updateRsvpToken(selectedEventId, token, payload)

    if ('error' in result) {
      toast.error(`Failed to update guest RSVP link: ${result.error}`)
      throw new Error(result.error)
    }

    toast.success('Guest RSVP link updated')
    await loadRsvpTokens()
  }, [selectedEventId, loadRsvpTokens, toast])

  const handleRevokeRsvpToken = useCallback(async (token: string) => {
    const result = await apiService.revokeRsvpToken(selectedEventId, token)

    if ('error' in result) {
      toast.error(`Failed to revoke guest RSVP link: ${result.error}`)
      throw new Error(result.error)
    }

    toast.success('Guest RSVP link revoked')
    await loadRsvpTokens()
  }, [selectedEventId, loadRsvpTokens, toast])

  // ---- Render ----

  const isLoading = isLoadingEvents || isLoadingAttendees || isLoadingCampaigns || isLoadingRsvpTokens || isLoadingConfig
  const loadingMessage = isLoadingEvents
    ? 'Loading events...'
    : isLoadingConfig
      ? 'Loading configuration...'
      : isLoadingAttendees
        ? 'Loading attendees...'
        : isLoadingCampaigns
          ? 'Loading campaigns...'
          : isLoadingRsvpTokens
            ? 'Loading guest RSVP links...'
            : 'Loading...'

  return (
    <div style={{ width: '100%', padding: '32px', boxSizing: 'border-box' }}>
      {/* Header with Back Button and Event Selector */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        marginBottom: '24px'
      }}>
        <h1 style={{ margin: 0, flex: 1 }}>Event report</h1>

        <div style={{ width: '280px' }}>
          <EventSelectorComponent
            events={events}
            selectedEventId={selectedEventId}
            onChange={handleEventChange}
            isLoading={isLoadingEvents}
            label="Search other events"
          />
        </div>
      </div>

      {/* Event Info Panel */}
      {selectedEvent && (
        <div style={{ marginBottom: '24px' }}>
          <EventInfoComponent
            event={selectedEvent}
            stats={stats}
          />
        </div>
      )}
      {canManageAttendees && selectedEvent && (
        <p>Attendee management preview. Changes are not saved to ESP and reset on refresh.</p>
      )}

      <div style={{ marginTop: '16px' }}>
        {!managerEventId && (
          <SegmentedControl
            aria-label="Registrations Dashboard"
            selectedKey={selectedTab}
            onSelectionChange={(key) => setSelectedTab(String(key))}
          >
            <SegmentedControlItem id="registrations">Registrations</SegmentedControlItem>
            <SegmentedControlItem id="campaigns">Campaigns</SegmentedControlItem>
            <SegmentedControlItem id="sessions">Sessions</SegmentedControlItem>
            <SegmentedControlItem id="guestRsvpUrls">Guest RSVP URLs</SegmentedControlItem>
          </SegmentedControl>
        )}
        <div style={{ paddingTop: '24px' }}>
          {eventsError && <p role="alert">{eventsError}</p>}
          {!isLoadingEvents && requestedEventId && !selectedEvent && !eventsError && (
            <p role="alert">This event is unavailable or you do not have access to its attendee dashboard.</p>
          )}
          {hasAttendeeLoadError && (
            <p role="alert">
              {isUsingMockAttendeesFallback
                ? 'Could not load live attendees for this event. The Registrations list and RSVP counts use mock data.'
                : 'Could not load attendees for this event.'}
            </p>
          )}
          {selectedTab === 'registrations' && !eventsError && (selectedEvent || !requestedEventId) && (
            <RegistrationsTab
              key={selectedEventId}
              selectedEventId={selectedEventId}
              attendees={attendees}
              columnConfig={effectiveColumnConfig}
              campaigns={campaigns}
              eventTitle={selectedEvent?.title || selectedEvent?.enTitle || ''}
              allowLiveAttendeeActions={!managerEventId && !isUsingMockAttendeesFallback && !previewEdits}
              hasAttendeeLoadError={hasAttendeeLoadError}
              isUsingMockAttendeesFallback={isUsingMockAttendeesFallback}
              additionalFields={additionalFields}
              onAddAttendee={selectedEventId && !isLoadingConfig ? onAddAttendee : undefined}
              onStatusChange={canEditRegistrations ? handleStatusChange : undefined}
              getStatusBlockReason={getStatusBlockReason}
            />
          )}
          {!managerEventId && selectedTab === 'campaigns' && (
            <CampaignsTab
              eventId={selectedEventId}
              event={selectedEvent}
              campaigns={campaigns}
              onCreateCampaign={handleCreateCampaign}
              onUpdateCampaign={handleUpdateCampaign}
              onDeleteCampaign={handleDeleteCampaign}
            />
          )}
          {!managerEventId && selectedTab === 'sessions' && (
            <SessionsTab
              eventId={selectedEventId}
              eventTitle={selectedEvent?.title || selectedEvent?.enTitle || ''}
              attendees={loadedAttendees ?? EMPTY_ATTENDEES}
            />
          )}
          {!managerEventId && selectedTab === 'guestRsvpUrls' && (
            <GuestRsvpUrlsTab
              eventId={selectedEventId}
              eventTitle={selectedEvent?.title || selectedEvent?.enTitle || ''}
              links={rsvpTokens}
              campaigns={campaigns}
              onGenerate={handleGenerateRsvpToken}
              onExtend={handleExtendRsvpToken}
              onRevoke={handleRevokeRsvpToken}
            />
          )}
        </div>
      </div>

      <BlurredLoadingOverlay
        visible={isLoading}
        message={loadingMessage}
        ariaLabel={loadingMessage.replace(/\.\.\.$/, '')}
      />
    </div>
  )
}

export default Registrations
