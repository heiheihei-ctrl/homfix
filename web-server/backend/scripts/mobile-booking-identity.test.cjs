const assert = require('node:assert/strict');
const { test } = require('node:test');

const { bookingCenter } = require('../dist/mobile/mobile-service-coverage');
const { parseMyKad } = require('../dist/mobile/mykad');

test('equivalent saved and new addresses select the same eligible center', () => {
  const centers = [{ id: '1', city: 'Shenzhen' }, { id: '2', city: 'Kuala Lumpur' }];
  const options = { centers, serviceCities: ['Shenzhen', 'Kuala Lumpur'], preferredId: '1' };
  for (const city of ['Kuala Lumpur', ' Kuala  Lumpur ', '吉隆坡', 'WP Kuala Lumpur']) {
    assert.equal(bookingCenter({ ...options, address: { city, countryCode: 'MY' } })?.id, '2');
  }
  assert.equal(bookingCenter({ ...options, address: { city: 'Seremban', countryCode: 'MY' } }), undefined);
  assert.equal(bookingCenter({ ...options, address: { city: '吉隆坡', countryCode: 'CN' } }), undefined);
  assert.equal(bookingCenter({
    ...options, serviceCities: ['Shenzhen'], address: { city: 'Kuala Lumpur', countryCode: 'MY' },
  }), undefined);
});

test('MyKad validates the numeric format, birth date and birthplace and infers gender', () => {
  assert.deepEqual(parseMyKad('000229-14-1231'), { number: '000229141231', gender: 'male' });
  assert.deepEqual(parseMyKad('000229141232'), { number: '000229141232', gender: 'female' });
  for (const number of ['010229141231', '001301141231', '000229001231', '00022914123', '000229 14 1231']) {
    assert.equal(parseMyKad(number), null, number);
  }
});
