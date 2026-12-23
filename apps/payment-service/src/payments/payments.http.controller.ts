import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { MidtransTransaction } from '../midtrans/midtrans.utils';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsHttpController {
  constructor(private readonly payments: PaymentsService) {}

  /** Midtrans HTTP notification (webhook). Signature-checked in the service. */
  @Post('notification')
  @HttpCode(200)
  notification(@Body() body: Partial<MidtransTransaction>) {
    return this.payments.handleNotification(body);
  }
}
