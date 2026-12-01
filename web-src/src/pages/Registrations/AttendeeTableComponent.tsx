/* 
* <license header>
*/

import React, { useMemo } from 'react'
import { Picker, PickerItem, Text } from '@react-spectrum/s2'
import { style } from '@react-spectrum/s2/style' with { type: 'macro' }
import type { Attendee, AttendeeColumnConfig, RegistrationStatus } from '../../types/attendee'
import { formatRegisteredDateMmDdYyyy, getAttendeeName } from '../../types/attendee'
import { DataTable, TableColumn } from '../../components/shared'
import { RSVP_STATUSES, RSVP_STATUS_LABELS } from './mockAttendeeManagement'

const ATTENDEE_TABLE_TEST_IDS = {
  root: 'attendee-table',
  emptyState: 'attendee-table-empty-state',
  pageInput: 'attendee-table-page-input',
  header: (columnKey: string) => `attendee-table-header-${columnKey}`,
  row: (itemKey: string) => `attendee-table-row-${itemKey}`,
}

interface AttendeeTableComponentProps {
  attendees: Attendee[]
  columnConfig: AttendeeColumnConfig[]
  selectedIds: Set<string>
  onSelectionChange: (ids: Set<string>) => void
  onAttendeeAction?: (action: 'view' | 'edit' | 'delete', attendee: Attendee) => void
  onStatusChange?: (attendeeId: string, status: RegistrationStatus) => void
  getStatusBlockReason?: (status: RegistrationStatus) => string | undefined
  /** Centered IllustratedMessage empty state (built by parent for correct title/copy/illustration) */
  emptyState: React.ReactNode
}

/**
 * Convert camelCase to Sentence Case for display
 */
function camelToSentenceCase(str: string): string {
  const result = str.replace(/([a-z])([A-Z])/g, '$1 $2')
  return result.charAt(0).toUpperCase() + result.slice(1)
}

/**
 * Render cell value based on column config
 */
function renderCellValue(attendee: Attendee, config: AttendeeColumnConfig): React.ReactNode {
  const { key, fallback } = config

  switch (key) {
    case 'name':
      return getAttendeeName(attendee)

    case 'checkedIn':
      return attendee.checkedIn ? 'yes' : 'no'

    case 'registrationStatus':
      return attendee.registrationStatus || fallback || 'registered'

    case 'creationTime': {
      const formatted = formatRegisteredDateMmDdYyyy(attendee.creationTime)
      return formatted || fallback || '-'
    }

    case 'modificationTime':
      const timestamp = attendee[key]
      if (timestamp) {
        return new Date(timestamp).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        })
      }
      return fallback || '-'

    case 'requiresTicket': {
      const v = attendee.requiresTicket
      if (v === null || v === undefined) return fallback || '-'
      return v ? 'yes' : 'no'
    }

    default: {
      const value = attendee[key]
      if (value === null || value === undefined || value === '') {
        return fallback || '-'
      }
      if (Array.isArray(value)) {
        return value.join(', ')
      }
      return String(value)
    }
  }
}

/**
 * Attendee table with dynamic columns from RSVP config
 */
export const AttendeeTableComponent: React.FC<AttendeeTableComponentProps> = ({
  attendees,
  columnConfig,
  emptyState,
  onStatusChange,
  getStatusBlockReason,
}) => {
  // Build columns from config
  const columns = useMemo<TableColumn<Attendee>[]>(() => {
    // Separate regular and sticky columns
    const regularCols = columnConfig.filter(c => !c.isSticky)
    const stickyCols = columnConfig.filter(c => c.isSticky)

    const buildColumn = (config: AttendeeColumnConfig): TableColumn<Attendee> => ({
      key: config.key,
      name: (config.label?.trim()
        ? config.label
        : camelToSentenceCase(config.key)
      ).toUpperCase(),
      width: config.width || 150,
      sortable: config.sortable !== false,
      render: (item) => {
        if (config.key !== 'registrationStatus' || !onStatusChange) return renderCellValue(item, config)
        const current = item.registrationStatus || 'registered'
        const statuses = RSVP_STATUSES.map(id => ({
          id,
          label: RSVP_STATUS_LABELS[id],
          reason: id === current ? undefined : getStatusBlockReason?.(id),
        }))
        return (
          <Picker
            aria-label={`RSVP status for ${item.email || getAttendeeName(item)}`}
            value={current}
            onChange={key => {
              const status = statuses.find(option => option.id === key)
              if (status && status.id !== current) onStatusChange(item.attendeeId, status.id)
            }}
            disabledKeys={statuses.filter(status => status.reason).map(status => status.id)}
            items={statuses}
            size="S"
            UNSAFE_className="attendee-status-picker "
            styles={style({ width: 'full' })}
          >
            {status => (
              <PickerItem id={status.id} textValue={status.label}>
                <Text slot="label">{status.label}</Text>
                {status.reason && <Text slot="description">{status.reason}</Text>}
              </PickerItem>
            )}
          </Picker>
        )
      },
      isSticky: config.isSticky
    })

    return [
      ...regularCols.map(c => buildColumn(c)),
      ...stickyCols.map((c) => buildColumn(c))
    ]
  }, [columnConfig, getStatusBlockReason, onStatusChange])

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '100%',
        overflow: 'hidden',
        minHeight: 480,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <DataTable
        columns={columns}
        data={attendees}
        actions={[]}
        getItemKey={(item) => item.attendeeId}
        pageSize={20}
        emptyState={emptyState}
        testIds={ATTENDEE_TABLE_TEST_IDS}
      />
    </div>
  )
}

export default AttendeeTableComponent
