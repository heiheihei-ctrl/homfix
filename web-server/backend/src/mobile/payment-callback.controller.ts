import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { PAYMENT_CALLBACK } from './assure-pay-client';
import { MobileOrdersService } from './mobile-orders.service';
import { document } from './mobile.utils';

@Controller()
export class PaymentCallbackController {
  constructor(private readonly orders: MobileOrdersService) {}

  @Public()
  @Post(PAYMENT_CALLBACK)
  @HttpCode(200)
  callback(@Body() body: unknown) {
    return this.orders.confirmPayment(document(body));
  }
}
