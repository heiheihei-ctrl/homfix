import { Role } from '@prisma/client';

/** JWT 校验通过后挂载在 request.user 上的用户信息 */
export interface AuthenticatedUser {
  id: number;
  username: string;
  role: Role;
  /** 业务中心账号：归属中心 */
  businessCenterId?: number | null;
  /** 业务中心名称 */
  businessCenterName?: string | null;
  /** 业务中心覆盖城市（用于数据范围隔离） */
  city?: string | null;
}

/** 业务中心账号只能看到本中心城市的数据 */
export function scopeCity(user: AuthenticatedUser | undefined): string | undefined {
  if (user?.role === Role.branch) {
    return user.city ?? '__no_city__';
  }
  return undefined;
}
