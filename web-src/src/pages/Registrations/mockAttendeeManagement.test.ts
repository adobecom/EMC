import type { Attendee } from '../../types/attendee'
import type { RsvpFormField } from '../../types/configApi'
import { getAdditionalAttendeeFields, getAttendeeListState, getRsvpStatusBlockReason, prepareMockAttendee } from './mockAttendeeManagement'

const existing: Attendee = {
  attendeeId: 'original',
  email: 'Existing@example.com',
  firstName: '',
  lastName: '',
  registrationStatus: 'declined',
  checkedIn: false,
}
const input = { email: ' new@example.com ', firstName: '', lastName: '', additionalFields: {} }
const capacity = { attendeeLimit: 2, allowWaitlisting: true }
const vacancy = { registered: 1, waitlisted: 0 }
const fullRegistration = { registered: 2, waitlisted: 0 }

describe('mock attendee management', () => {
  it('allows preview edits after the live attendees fail to load, but does not grant management access', () => {
    const failedResult = { eventId: 'event' }
    expect(getAttendeeListState('event', failedResult, true)).toMatchObject({
      hasAttendeeLoadError: true,
      isUsingMockAttendeesFallback: true,
      canEditRegistrations: true,
    })
    expect(getAttendeeListState('event', failedResult, false)).toMatchObject({
      hasAttendeeLoadError: true,
      isUsingMockAttendeesFallback: false,
      canEditRegistrations: false,
    })
  })

  it('does not use mock attendees while waiting for the selected event or after a successful empty response', () => {
    expect(getAttendeeListState('event', { eventId: 'other-event' }, true)).toMatchObject({
      isLoadingAttendees: true,
      isUsingMockAttendeesFallback: false,
      canEditRegistrations: false,
    })
    expect(getAttendeeListState('event', { eventId: 'event', attendees: [] }, true)).toMatchObject({
      loadedAttendees: [],
      hasAttendeeLoadError: false,
      isUsingMockAttendeesFallback: false,
      canEditRegistrations: true,
    })
  })

  it('accepts email alone and assigns the last available registration spot', () => {
    expect(prepareMockAttendee(input, [existing], capacity, vacancy)).toEqual({
      attendee: { email: 'new@example.com', firstName: '', lastName: '', registrationStatus: 'registered' },
    })
  })

  it.each(['', 'not-an-email', ' existing@EXAMPLE.COM '])('rejects invalid or duplicate email %j', email => {
    expect(prepareMockAttendee({ ...input, email }, [existing], capacity, vacancy))
      .toMatchObject({ error: { field: 'email' } })
  })

  it('assigns the waitlist when full and rejects the add if waitlisting is disabled', () => {
    expect(prepareMockAttendee(input, [], capacity, fullRegistration))
      .toMatchObject({ attendee: { registrationStatus: 'waitlisted' } })
    expect(prepareMockAttendee(input, [], { ...capacity, allowWaitlisting: false }, fullRegistration))
      .toEqual({ error: { message: 'Registration is full. Waitlisting is not enabled for this event.' } })
    expect(prepareMockAttendee(input, [], { ...capacity, waitlistLimit: 2 }, { registered: 2, waitlisted: 2 }))
      .toEqual({ error: { message: 'Registration is full. The waitlist is full.' } })
  })

  it('blocks unavailable destinations without blocking a decline or an open spot', () => {
    const closed = { ...capacity, allowWaitlisting: false }
    expect(getRsvpStatusBlockReason('registered', closed, fullRegistration)).toBe('Registration is full.')
    expect(getRsvpStatusBlockReason('waitlisted', closed, fullRegistration)).toContain('not enabled')
    expect(getRsvpStatusBlockReason('declined', closed, fullRegistration)).toBeUndefined()
    expect(getRsvpStatusBlockReason('registered', closed, vacancy)).toBeUndefined()
  })

  it('uses the event field order and excludes base, consent, system, and unavailable fields', () => {
    const field = (name: string): RsvpFormField => ({
      field: name, label: name, type: 'text', placeholder: '', required: true, options: [], default: '',
    })
    const fields = ['email', 'companyName', 'jobTitle', 'consentStringId', 'registrationStatus', 'department'].map(field)
    const visible = ['jobTitle', 'email', 'companyName', 'consentStringId', 'registrationStatus', 'unknown', 'jobTitle']
    expect(getAdditionalAttendeeFields(fields, visible).map(item => item.field)).toEqual(['jobTitle', 'companyName'])
    expect(getAdditionalAttendeeFields(fields, [])).toEqual([])
  })
})
