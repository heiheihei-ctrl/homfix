import { BadRequestException, Body, Controller, Get, Header, HttpCode, Post, Query } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { PAYMENT_CALLBACK, PAYMENT_RETURN } from './assure-pay-client';
import { MobileOrdersService } from './mobile-orders.service';
import { document } from './mobile.utils';
import { AfterSalesService } from '../management/after-sales.service';

@Controller()
export class PaymentCallbackController {
  constructor(private readonly orders: MobileOrdersService, private readonly afterSales: AfterSalesService) {}

  @Public()
  @Get(PAYMENT_RETURN)
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  returnToApp(@Query('order') order: unknown) {
    if (typeof order !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(order)) {
      throw new BadRequestException('Invalid order number.');
    }
    const url = 'homfixuser://order/' + encodeURIComponent(order);
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Return to Homfix</title>
</head>
<body>
  <p><a href="${url}">Open Homfix order</a></p>
  <script>window.location.replace(${JSON.stringify(url)})</script>
</body>
</html>`;
  }

  @Public()
  @Post(PAYMENT_CALLBACK)
  @HttpCode(200)
  callback(@Body() body: unknown) {
    if (document(body).eventType === 'refund.succeeded') return this.afterSales.confirmRefund(document(body));
    return this.orders.confirmPayment(document(body));
  }
}
