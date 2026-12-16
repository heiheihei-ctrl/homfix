import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';

type Action = 'read' | 'create' | 'update' | 'delete' | 'review' | 'photos' | 'upload' | 'handle';
type Policy = { menu: string } & Partial<Record<Action, Role[]>>;

const editors: Role[] = [Role.admin, Role.manager];
const support = [...editors, Role.staff];
const shared = [...editors, Role.branch];
const finance = [Role.admin, Role.finance];

function crud(menu: string, roles = editors): Policy {
  return { menu, read: roles, create: roles, update: roles, delete: roles };
}

// Any missing module or operation is denied, including generic withdrawal and after-sale writes.
const policies: Record<string, Policy> = {
  withdrawals: { menu: 'withdrawals', read: finance, review: finance },
  'after-sales': { menu: 'after-sales', read: [...support, Role.branch], handle: [...support, Role.branch] },
  'worker-credentials': { menu: 'worker-credentials', read: editors, photos: editors, update: editors },
  'worker-certs': { menu: 'worker-certs', read: editors, photos: editors, update: editors },
  'skill-dictionary': { ...crud('skills'), read: [...shared, Role.staff] },
  materials: { ...crud('materials'), read: shared },
  'material-categories': { ...crud('material-categories'), read: shared },
  coupons: crud('/marketing/coupons'),
  settings: crud('settings'),
  'pricing-rules': crud('pricing-rules'),
  'warranty-rules': crud('warranty-rules'),
  blacklist: crud('blacklist'),
  'risk-control': crud('risk-control'),
  courses: { ...crud('training-courses', support), upload: support },
  certificates: crud('training-certificates', support),
  tickets: crud('customer-service', support),
  'cert-applications': crud('cert-applications'),
  'cert-sessions': crud('cert-sessions'),
  'cert-centers': crud('cert-sessions'),
  stores: crud('business-centers'),
  partners: crud('personnel'),
  projects: crud('risk-control'),
  inspections: crud('risk-control'),
};

export function managementMenu(module: string, action: Action, role: Role): string {
  const policy = Object.hasOwn(policies, module) ? policies[module] : undefined;
  if (!policy?.[action]?.includes(role)) throw new ForbiddenException('无权执行该模块操作');
  if (policy.menu.startsWith('/')) return policy.menu;
  return (role === Role.branch ? '/branch/' : '/admin/') + policy.menu;
}
