import React, { useRef, useState } from 'react'
import {
  Button, Checkbox, CheckboxGroup, Content, Dialog, Disclosure,
  DisclosurePanel, DisclosureTitle, Form, Heading, Picker, PickerItem, Radio,
  RadioGroup, TextArea, TextField,
} from '@react-spectrum/s2'
import { style } from '@react-spectrum/s2/style' with { type: 'macro' }
import type { RsvpFormField } from '../../types/configApi'
import type { AddAttendeeError, AddAttendeeInput } from './mockAttendeeManagement'

interface AddAttendeeDialogProps {
  fields: RsvpFormField[]
  onAdd: AddAttendeeHandler
}

export type AddAttendeeHandler = (input: AddAttendeeInput) =>
  AddAttendeeError | undefined | Promise<AddAttendeeError | undefined>

const fieldStyles = style({ width: 'full' })
// Spectrum Form fields default to column one; let the nested grids place them.
const gridFieldStyles = style({ width: 'full', gridColumnStart: 'auto' })
const fieldGrid = style({
  display: 'grid',
  gridTemplateColumns: {
    default: 'minmax(0, 1fr)',
    sm: 'repeat(2, minmax(0, 1fr))',
  },
  alignItems: 'start',
  gap: 16,
})

function AdditionalField({ field, value, onChange }: {
  field: RsvpFormField
  value?: string | string[]
  onChange: (value: string | string[]) => void
}) {
  const label = field.label?.trim() || field.field
  const { options, displayAs, placeholder } = field

  if (field.type === 'multi-select') {
    if (displayAs === 'combobox') {
      return (
        <Picker label={label} styles={gridFieldStyles} selectionMode="multiple" value={Array.isArray(value) ? value : []}
          onChange={keys => onChange(keys.map(String))}>
          {options.map(option => <PickerItem key={option.value} id={option.value}>{option.label}</PickerItem>)}
        </Picker>
      )
    }
    return (
      <CheckboxGroup label={label} styles={gridFieldStyles} value={Array.isArray(value) ? value : []} onChange={onChange}>
        {options.map(option => <Checkbox key={option.value} value={option.value}>{option.label}</Checkbox>)}
      </CheckboxGroup>
    )
  }
  if (field.type === 'select') {
    if (displayAs === 'radio') {
      return (
        <RadioGroup label={label} styles={gridFieldStyles} value={typeof value === 'string' ? value : ''} onChange={onChange}>
          {options.map(option => <Radio key={option.value} value={option.value}>{option.label}</Radio>)}
        </RadioGroup>
      )
    }
    return (
      <Picker label={label} styles={gridFieldStyles} value={typeof value === 'string' ? value : null}
        onChange={key => onChange(key === null ? '' : String(key))}>
        {options.map(option => <PickerItem key={option.value} id={option.value}>{option.label}</PickerItem>)}
      </Picker>
    )
  }
  const text = typeof value === 'string' ? value : ''
  if (displayAs === 'text-area') {
    return <TextArea label={label} placeholder={placeholder} styles={gridFieldStyles} value={text} onChange={onChange} />
  }
  const type = displayAs === 'phone' ? 'tel'
    : displayAs === 'email' || displayAs === 'number' || displayAs === 'date' || displayAs === 'url' ? displayAs
      : 'text'
  return <TextField label={label} type={type} placeholder={placeholder} styles={gridFieldStyles} value={text} onChange={onChange} />
}

function AddAttendeeForm({ fields, onAdd, close }: AddAttendeeDialogProps & { close: () => void }) {
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [additionalFields, setAdditionalFields] = useState<AddAttendeeInput['additionalFields']>({})
  const [error, setError] = useState<AddAttendeeError>()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitting = useRef(false)

  return (
    <>
      <Heading slot="title">Add attendee</Heading>
      <Content>
        <Form validationBehavior="aria" styles={fieldStyles} isDisabled={isSubmitting} onSubmit={async event => {
          event.preventDefault()
          if (submitting.current) return
          submitting.current = true
          setIsSubmitting(true)
          setError(undefined)
          try {
            const result = await onAdd({ email, firstName, lastName, additionalFields })
            if (result) setError(result)
            else close()
          } catch (error) {
            console.error('Could not complete the Add attendee request:', error)
            setError({ message: 'Could not confirm the registration. Check the attendee list before trying again.' })
          } finally {
            submitting.current = false
            setIsSubmitting(false)
          }
        }}>
          <TextField
            label="Email"
            styles={fieldStyles}
            autoFocus
            type="email"
            isRequired
            value={email}
            onChange={value => {
              setEmail(value)
              setError(undefined)
            }}
            isInvalid={error?.field === 'email'}
            errorMessage={error?.field === 'email' ? <span role="alert">{error.message}</span> : undefined}
          />
          <div className={fieldGrid}>
            <TextField label="First name" styles={gridFieldStyles} value={firstName} onChange={setFirstName} />
            <TextField label="Last name" styles={gridFieldStyles} value={lastName} onChange={setLastName} />
          </div>
          {fields.length > 0 && (
            <Disclosure isQuiet>
              <DisclosureTitle>Show additional fields</DisclosureTitle>
              <DisclosurePanel>
                <div className={fieldGrid}>
                  {fields.map(field => (
                    <AdditionalField
                      key={field.field}
                      field={field}
                      value={additionalFields[field.field]}
                      onChange={value => setAdditionalFields(current => ({ ...current, [field.field]: value }))}
                    />
                  ))}
                </div>
              </DisclosurePanel>
            </Disclosure>
          )}
          {error && !error.field && <span role="alert">{error.message}</span>}
          <div className={style({ display: 'flex', justifyContent: 'end', gap: 8 })}>
            <Button variant="secondary" onPress={close} isDisabled={isSubmitting}>Cancel</Button>
            <Button variant="accent" type="submit" isPending={isSubmitting}>Add attendee</Button>
          </div>
        </Form>
      </Content>
    </>
  )
}

export function AddAttendeeDialog(props: AddAttendeeDialogProps) {
  return (
    <Dialog>
      {({ close }) => <AddAttendeeForm {...props} close={close} />}
    </Dialog>
  )
}
