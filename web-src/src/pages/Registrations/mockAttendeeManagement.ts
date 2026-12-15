import type { Attendee, AttendeeStats, RegistrationStatus } from '../../types/attendee'
import type { RsvpFormField } from '../../types/configApi'
import type { EventApiResponse } from '../../types/domain'
import { isSelectableField } from '../../utils/rsvpFieldDefinitions'

export const RSVP_STATUSES = ['registered', 'waitlisted', 'declined'] as const
export const RSVP_STATUS_LABELS: Record<RegistrationStatus, string> = {
  registered: 'Registered',
  waitlisted: 'Waitlisted',
  declined: 'Declined',
}

const EXCLUDED_FIELDS = new Set([
  'email', 'firstName', 'lastName', 'name',
  'attendeeId', 'externalAttendeeId', 'eventId', 'registrationStatus', 'checkedIn',
  'creationTime', 'modificationTime', 'campaignId', 'isGuest', 'invitedBy',
  'consent', 'consentStringId', 'contactMethods', 'shareInfoWithPartners', 'registrationSource', 'addedBy',
  'submit', 'clear', 'heading', 'divider', 'legal', 'constructor', 'prototype', '__proto__',
])

export function getAdditionalAttendeeFields(fields: RsvpFormField[], visibleFields?: string[]): RsvpFormField[] {
  const eligible = new Map(
    fields
      .filter(field => field.field && !EXCLUDED_FIELDS.has(field.field)
        && (field.type === 'text' || isSelectableField(field)))
      .map(field => [field.field, field])
  )
  return (visibleFields ? [...new Set(visibleFields)] : [...eligible.keys()])
    .flatMap(key => {
      const field = eligible.get(key)
      return field ? [field] : []
    })
}

export interface AddAttendeeInput {
  email: string
  firstName: string
  lastName: string
  additionalFields: Record<string, string | string[]>
}

export type AddAttendeeError = { message: string; field?: 'email' }

export interface AttendeeLoadResult {
  eventId: string
  attendees?: Attendee[]
}

export function getAttendeeListState(
  eventId: string,
  result: AttendeeLoadResult | undefined,
  canManageAttendees: boolean
) {
  const hasResult = !!eventId && result?.eventId === eventId
  const loadedAttendees = hasResult ? result.attendees : undefined
  const hasAttendeeLoadError = hasResult && !loadedAttendees

  return {
    loadedAttendees,
    isLoadingAttendees: !!eventId && !hasResult,
    hasAttendeeLoadError,
    isUsingMockAttendeesFallback: canManageAttendees && hasAttendeeLoadError,
    canEditRegistrations: canManageAttendees && hasResult,
  }
}

type EventCapacity = Pick<EventApiResponse, 'attendeeLimit' | 'allowWaitlisting'> & { waitlistLimit?: number }
type CapacityStats = Pick<AttendeeStats, 'registered' | 'waitlisted'>

export function getRsvpStatusBlockReason(
  status: RegistrationStatus,
  event: EventCapacity,
  stats: CapacityStats
): string | undefined {
  if (status === 'registered' && event.attendeeLimit && stats.registered >= event.attendeeLimit) {
    return 'Registration is full.'
  }
  if (status === 'waitlisted') {
    if (!event.allowWaitlisting) return 'Waitlisting is not enabled for this event.'
    if (event.waitlistLimit !== undefined && stats.waitlisted >= event.waitlistLimit) {
      return 'The waitlist is full.'
    }
  }
  return undefined
}

export function prepareMockAttendee(
  input: AddAttendeeInput,
  attendees: Attendee[],
  event: EventCapacity,
  stats: CapacityStats
): { attendee: Omit<AddAttendeeInput, 'additionalFields'> & { registrationStatus: RegistrationStatus } }
  | { error: AddAttendeeError } {
  const email = input.email.trim()
  if (!email) return { error: { field: 'email', message: 'Enter an email address.' } }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: { field: 'email', message: 'Enter a valid email address.' } }
  }
  if (attendees.some(attendee => attendee.email?.trim().toLowerCase() === email.toLowerCase())) {
    return { error: { field: 'email', message: 'An attendee with this email already exists for this event.' } }
  }

  const registrationBlock = getRsvpStatusBlockReason('registered', event, stats)
  const waitlistBlock = getRsvpStatusBlockReason('waitlisted', event, stats)
  if (registrationBlock && waitlistBlock) {
    return { error: { message: `${registrationBlock} ${waitlistBlock}` } }
  }
  return {
    attendee: {
      email,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      registrationStatus: registrationBlock ? 'waitlisted' : 'registered',
    },
  }
}
