import type { RsvpFormField } from '../../types/configApi'
import { buildAdminAddAttendeeRequest, getAdditionalAttendeeFields } from './attendeeRegistration'

const field = (name: string): RsvpFormField => ({
  field: name, label: name, type: 'text', placeholder: '', required: true, options: [], default: '',
})

describe('admin attendee form', () => {
  it('uses the event field order and excludes base, consent, system, and unavailable fields', () => {
    const fields = ['email', 'companyName', 'jobTitle', 'consentStringId', 'registrationStatus', 'department'].map(field)
    const visible = ['jobTitle', 'email', 'companyName', 'consentStringId', 'registrationStatus', 'unknown', 'jobTitle']
    expect(getAdditionalAttendeeFields(fields, visible).map(item => item.field)).toEqual(['jobTitle', 'companyName'])
    expect(getAdditionalAttendeeFields(fields, [])).toEqual([])
  })

  it('sends email alone when the optional fields are blank', () => {
    expect(buildAdminAddAttendeeRequest({
      email: ' person@example.test ', firstName: ' ', lastName: '',
      additionalFields: { companyName: ' ', interests: [] },
    }, [field('companyName'), field('interests')])).toEqual({ email: 'person@example.test' })
  })

  it('sends only configured values and keeps multi-select values as arrays', () => {
    expect(buildAdminAddAttendeeRequest({
      email: 'person@example.test', firstName: ' Sam ', lastName: '',
      additionalFields: { companyName: ' Example ', interests: ['design'], addedBy: 'other', hiddenField: 'ignored' },
    }, ['companyName', 'interests', 'addedBy'].map(field))).toEqual({
      email: 'person@example.test', firstName: 'Sam', companyName: 'Example', interests: ['design'],
    })
  })
})
