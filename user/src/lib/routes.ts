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
  search: asHref('/search'),
  diagnosis: (mode: 'photo' | 'voice') => asHref(`/diagnosis?mode=${mode}`),
  booking: (serviceId: string) => asHref(`/booking/${serviceId}`),
  order: (id: string) => asHref(`/order/${id}`),
  cancelOrder: (id: string) => asHref('/order-cancel?orderId=' + encodeURIComponent(id)),
  afterSale: (orderId: string) => asHref(`/order-after-sale?orderId=${orderId}`),
  houses: asHref('/houses'),
  addHouse: asHref('/houses?add=1'),
  favorites: asHref('/favorites'),
  footprints: asHref('/footprints'),
  coupons: asHref('/coupons'),
  contracts: asHref('/contracts'),
  contract: (id: string) => asHref(`/contracts/${id}`),
  settings: asHref('/settings'),
  notifications: asHref('/notifications'),
  support: asHref('/support'),
  center: asHref('/center'),
  caseStudy: (id: string) => asHref(`/case/${id}`),
};
