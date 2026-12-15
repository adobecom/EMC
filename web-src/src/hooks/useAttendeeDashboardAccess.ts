import { env } from '../config/env'
import { useGroup } from '../contexts/GroupContext'
import { checkPermission } from './useHasPermission'

const PREVIEW_MANAGER_GROUP = 'emc-mock-attendee-managers'
export const PREVIEW_MANAGER_EVENT = 'emc-mock-managed-event'

export function useAttendeeDashboardAccess() {
  const { activeGroup, activeRole, permissions, groupVersion, isLoading } = useGroup()
  const previewEnabled = !env.ATTENDEE_ADMIN_ADD_ENABLED && env.isLocalhost()
    && env.ENVIRONMENT !== 'prod' && env.ENVIRONMENT !== 'stage'
    && new URLSearchParams(window.location.search).get('attendeeManagementMock') === 'true'
  const roleResolved = activeGroup?.roleId === activeRole?.roleId
  const managerEventId = previewEnabled && roleResolved && activeGroup?.groupId === PREVIEW_MANAGER_GROUP
    ? PREVIEW_MANAGER_EVENT
    : undefined
  const canReadEvents = roleResolved && !managerEventId && checkPermission(permissions, 'event', 'read')
  const canEditEvents = canReadEvents && checkPermission(permissions, 'event', 'write')
  const canManageAttendees = previewEnabled && (!!managerEventId || canEditEvents)

  return {
    canViewDashboard: canReadEvents || !!managerEventId,
    canManageAttendees,
    canAddAttendeesLive: env.ATTENDEE_ADMIN_ADD_ENABLED && canEditEvents,
    managerEventId,
    groupId: activeGroup?.groupId,
    groupVersion,
    isLoading,
  }
}
