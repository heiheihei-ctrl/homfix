import type { Href } from 'expo-router';

/** Central place for navigation targets so screens never hard-code route strings. */
const asHref = (path: string): Href => path as Href;

export const routes = {
  home: asHref('/'),
  login: asHref('/login'),
  register: asHref('/register'),
  category: (categoryId?: string) =>
    (categoryId ? `/category?categoryId=${categoryId}` : '/category') as Href,
  /** 分类页：展示二级分类 tab 与该分类下的服务 */
  categoryDetail: (categoryId: string) => asHref(`/category/${categoryId}`),
  /** 服务详情页：单个服务的介绍、评价、收费与预约 */
  service: (serviceId: string) => asHref(`/service/${serviceId}`),
  orders: (filter?: string) => (filter ? `/orders?filter=${filter}` : '/orders') as Href,
  profile: asHref('/profile'),
  personalProfile: asHref('/personal-profile'),
  changePhone: asHref('/change-phone'),
  changeEmail: asHref('/change-email'),
  accountRecovery: asHref('/account-recovery'),
  search: asHref('/search'),
  assistant: asHref('/diagnosis'),
  booking: (serviceId: string, houseId?: string) =>
    asHref(
      `/booking/${encodeURIComponent(serviceId)}${houseId ? `?houseId=${encodeURIComponent(houseId)}` : ''}`,
    ),
  bookingWithCard: (serviceId: string, cardId: string) =>
    asHref(`/booking/${encodeURIComponent(serviceId)}?membershipCardId=${encodeURIComponent(cardId)}`),
  order: (id: string) => asHref(`/order/${id}`),
  cancelOrder: (id: string) => asHref('/order-cancel?orderId=' + encodeURIComponent(id)),
  rejectAcceptance: (orderId: string) =>
    asHref('/order-after-sale?orderId=' + encodeURIComponent(orderId) + '&mode=acceptance'),
  afterSale: (orderId: string) => asHref(`/order-after-sale?orderId=${orderId}`),
  orderReview: (orderId: string) => asHref(`/order-review?orderId=${encodeURIComponent(orderId)}`),
  houses: asHref('/houses'),
  addHouse: (serviceId?: string) =>
    asHref(serviceId ? `/house-add?serviceId=${encodeURIComponent(serviceId)}` : '/house-add'),
  editHouse: (houseId: string) => asHref(`/house-add?houseId=${encodeURIComponent(houseId)}`),
  favorites: asHref('/favorites'),
  footprints: asHref('/footprints'),
  coupons: asHref('/coupons'),
  membershipCards: asHref('/membership-cards'),
  membershipCard: (view: 'details' | 'services' | 'confirm', cardId: number) =>
    asHref(`/membership-cards?view=${view}&cardId=${cardId}`),
  myMembershipCards: asHref('/membership-cards?view=mine'),
  membershipCardSuccess: (orderId: string) => asHref(`/membership-cards?view=success&orderId=${encodeURIComponent(orderId)}`),
  contracts: asHref('/contracts'),
  contract: (id: string) => asHref(`/contracts/${id}`),
  settings: asHref('/settings'),
  notifications: asHref('/notifications'),
  support: asHref('/support'),
  caseStudy: (id: string) => asHref(`/case/${id}`),
};
