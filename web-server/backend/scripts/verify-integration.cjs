const assert = require('node:assert/strict');
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const base = process.env.VERIFY_API_URL || 'http://127.0.0.1:3000/api';
async function request(route, options = {}) {
  const response = await fetch(base + route, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const body = await response.json();
  if (
    response.status !== (options.status || 200) &&
    !(!options.status && response.status === 201)
  ) {
    throw new Error(`${route}: ${response.status} ${JSON.stringify(body)}`);
  }
  return body;
}
async function login(phone, worker = false) {
  const { demoCode } = await request('/mobile/auth/otp/send', { method: 'POST', body: { phone } });
  if (!demoCode) throw new Error('This integration test requires local demo OTP mode.');
  return request(worker ? '/mobile/auth/worker-login' : '/mobile/auth/login', {
    method: 'POST',
    body: { mode: 'phone', phone, code: demoCode },
  });
}

async function main() {
  if (!process.env.HOMFIX_ADMIN_PASSWORD) throw new Error('HOMFIX_ADMIN_PASSWORD is required');
  const suffix = String(Date.now()).slice(-8);
  const phone = '+6019' + suffix;
  const secondPhone = '+6018' + suffix;
  const customer = await login(phone);
  const token = customer.accessToken;
  const services = await request('/mobile/services', { token });
  assert(services.items.length > 0);
  const service = services.items.find((item) => item.categoryId === 'repair');
  const centers = await request('/mobile/centers', { token });
  const center = centers.find((item) => item.id === service.centerId);
  const house = await request('/mobile/houses', {
    token,
    method: 'POST',
    body: {
      label: 'Integration test',
      contactName: 'Integration Test',
      phone,
      addressLine: 'Test address',
      city: center.city,
      state: center.city,
      postcode: '50000',
      isDefault: true,
    },
  });
  const order = await request('/mobile/orders', {
    token,
    method: 'POST',
    body: {
      serviceId: service.id,
      houseId: house.id,
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      contactName: 'Integration Test',
      contactPhone: phone,
      timeSlot: 'morning',
    },
  });
  const admin = await request('/auth/login', {
    method: 'POST',
    body: { username: 'admin', password: process.env.HOMFIX_ADMIN_PASSWORD },
  });
  const stored = await prisma.order.findUniqueOrThrow({ where: { orderNo: order.id } });
  const technician = await prisma.technician.findFirstOrThrow({
    where: { city: center.city, status: 'AVAILABLE' },
  });
  const workerAccount = await prisma.mobileAccount.findUniqueOrThrow({
    where: { technicianId: technician.id },
  });
  await request(`/orders/${stored.id}/assign`, {
    token: admin.accessToken,
    method: 'PATCH',
    body: { technicianName: technician.name },
  });
  const worker = await login(workerAccount.phone, true);
  const workerToken = worker.accessToken;
  const tasks = await request('/mobile/worker/tasks', { token: workerToken });
  assert(tasks.items.some((item) => item.orderId === order.id));
  const courses = await request('/mobile/worker/courses', { token: workerToken });
  for (const course of courses.items.filter((item) => item.type === 'required')) {
    await request(`/mobile/worker/courses/${course.id}/progress`, {
      token: workerToken,
      method: 'POST',
      body: { chapterIndex: course.chapters.length - 1 },
    });
  }
  const taskRoute = `/mobile/worker/tasks/${stored.id}/actions`;
  const action = (name, payload = {}) =>
    request(taskRoute, { token: workerToken, method: 'POST', body: { action: name, payload } });
  await action('accept');
  await action('checkin', {
    latitude: 3.1,
    longitude: 101.6,
    photos: ['https://example.com/before.jpg'],
  });
  await action('quote', { visitFee: 50, laborFee: 700, urgentFee: 0, materials: [] });
  let detail = await request(`/mobile/orders/${order.id}`, { token });
  assert.equal(detail.state, 'repair_quote');
  assert.equal(detail.repairQuote.laborFee, 700);
  await request(`/mobile/orders/${order.id}/actions`, {
    token,
    method: 'POST',
    body: { action: 'approve_quote' },
  });
  detail = await request(`/mobile/orders/${order.id}`, { token });
  assert.equal(detail.state, 'pay_first');
  await action('complete', {
    photos: ['https://example.com/after.jpg'],
    oldPartPhotos: ['https://example.com/part.jpg'],
  });
  detail = await request(`/mobile/orders/${order.id}`, { token });
  assert.equal(detail.state, 'repair_acceptance');
  assert.equal(detail.photoWall.after.length, 1);
  await request(`/mobile/orders/${order.id}/actions`, {
    token,
    method: 'POST',
    body: { action: 'accept_work' },
  });
  const adminOrder = await request(`/orders/${stored.id}`, { token: admin.accessToken });
  assert.equal(adminOrder.status, 'COMPLETED');
  assert.equal(adminOrder.amount, 700);
  const other = await login(secondPhone);
  await request(`/mobile/orders/${order.id}`, { token: other.accessToken, status: 404 });
  await request('/orders', { token, status: 401 });
  await request('/mobile/worker/tasks', { token, status: 403 });
  await request(`/mobile/orders/${order.id}`, { token: workerToken, status: 403 });
  await request('/mobile/auth/worker-session', { token: workerToken });
  const cors = await fetch(base + '/health', { headers: { Origin: 'http://localhost:8082' } });
  assert.equal(cors.headers.get('access-control-allow-origin'), 'http://localhost:8082');
  console.log(
    'PASS: customer booking -> admin assignment -> worker check-in/quote/completion -> customer acceptance -> admin status.',
  );
  console.log(
    'PASS: account isolation, mobile/admin token isolation, worker session, persisted photos, CORS.',
  );
  console.log('Verified order:', order.id);
  await prisma.order.delete({ where: { id: stored.id } });
  await prisma.mobileAccount.update({
    where: { id: workerAccount.id },
    data: { state: workerAccount.state },
  });
  await prisma.mobileAccount.deleteMany({ where: { phone: { in: [phone, secondPhone] } } });
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
