import type { AdminAddAttendeeRequest } from '../../types/attendee'
import type { RsvpFormField } from '../../types/configApi'
import { isSelectableField } from '../../utils/rsvpFieldDefinitions'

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

export function buildAdminAddAttendeeRequest(
  input: AddAttendeeInput,
  fields: RsvpFormField[]
): AdminAddAttendeeRequest {
  const payload: AdminAddAttendeeRequest = { email: input.email.trim() }
  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  if (firstName) payload.firstName = firstName
  if (lastName) payload.lastName = lastName
  for (const { field } of fields) {
    if (EXCLUDED_FIELDS.has(field)) continue
    const value = input.additionalFields[field]
    const normalized = typeof value === 'string' ? value.trim() : value
    if (normalized?.length) payload[field] = normalized
  }
  return payload
}
