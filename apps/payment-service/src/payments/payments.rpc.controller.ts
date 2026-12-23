import { Controller, UseFilters } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  CreatePaymentRequest,
  ListPaymentsByBookingRequest,
  PaymentOrderRequest,
  PaymentPatterns,
  PaymentView,
} from '@app/shared';
import { RpcErrorFilter } from '../common/rpc-error.filter';
import { PaymentsService } from './payments.service';

/** TCP request/response handlers called by main-api with `client.send()`. */
@Controller()
@UseFilters(RpcErrorFilter)
export class PaymentsRpcController {
  constructor(private readonly payments: PaymentsService) {}

  @MessagePattern(PaymentPatterns.CREATE)
  create(@Payload() req: CreatePaymentRequest): Promise<PaymentView> {
    return this.payments.create(req);
  }

  @MessagePattern(PaymentPatterns.GET)
  get(@Payload() req: PaymentOrderRequest): Promise<PaymentView> {
    return this.payments.get(req?.orderId);
  }

  @MessagePattern(PaymentPatterns.REFRESH)
  refresh(@Payload() req: PaymentOrderRequest): Promise<PaymentView> {
    return this.payments.refresh(req?.orderId);
  }

  @MessagePattern(PaymentPatterns.LIST_BY_BOOKING)
  listByBooking(@Payload() req: ListPaymentsByBookingRequest): Promise<PaymentView[]> {
    return this.payments.listByBooking(Number(req?.bookingId));
  }
}
