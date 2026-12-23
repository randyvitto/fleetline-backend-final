import { Controller, Get, Header, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { PaymentView } from '@app/shared';
import type { Response } from 'express';
import { PaymentsService } from '../payments/payments.service';

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const idr = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

/**
 * Offline stand-in for the Snap page (MIDTRANS_MOCK=true only; 404 otherwise).
 * Browser forms post with ?redirect=1 and come back to the page; scripts get JSON.
 */
@Controller('mock')
export class MockController {
  constructor(private readonly payments: PaymentsService) {}

  @Get(':orderId')
  @Header('Content-Type', 'text/html; charset=utf-8')
  async page(@Param('orderId') orderId: string): Promise<string> {
    this.payments.assertMock();
    return renderPage(await this.payments.get(orderId));
  }

  @Post(':orderId/pay')
  @HttpCode(200)
  async pay(@Param('orderId') orderId: string, @Query('redirect') redirect: string, @Res({ passthrough: true }) res: Response) {
    const view = await this.payments.mockPay(orderId);
    return this.reply(view, redirect, res);
  }

  @Post(':orderId/expire')
  @HttpCode(200)
  async expire(@Param('orderId') orderId: string, @Query('redirect') redirect: string, @Res({ passthrough: true }) res: Response) {
    const view = await this.payments.mockExpire(orderId);
    return this.reply(view, redirect, res);
  }

  private reply(view: PaymentView, redirect: string | undefined, res: Response) {
    if (redirect === '1') {
      res.redirect(303, `/mock/${encodeURIComponent(view.orderId)}`);
      return;
    }
    return view;
  }
}

function renderPage(p: PaymentView): string {
  const orderId = escapeHtml(p.orderId);
  const action = (verb: string) => `/mock/${encodeURIComponent(p.orderId)}/${verb}?redirect=1`;
  const rows = p.items
    .map(
      (i) =>
        `<tr><td>${escapeHtml(i.name)}</td><td>${i.quantity}</td><td class="r">${idr(i.price * i.quantity)}</td></tr>`,
    )
    .join('');
  const buttons =
    p.status === 'pending'
      ? `<form method="post" action="${action('pay')}"><button class="pay">Pay</button></form>
         <form method="post" action="${action('expire')}"><button class="expire">Expire</button></form>`
      : `<p>This order is <b>${p.status}</b>. You can close this page and return to FleetLine.</p>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mock payment ${orderId}</title>
<style>
 body{font-family:system-ui,sans-serif;max-width:480px;margin:2rem auto;padding:0 1rem;color:#1f2933}
 .banner{background:#fff3c4;border:1px solid #f0b429;padding:.5rem .75rem;border-radius:6px;font-size:.9rem}
 table{width:100%;border-collapse:collapse;margin:1rem 0} td{padding:.35rem 0;border-bottom:1px solid #e4e7eb}
 .r{text-align:right} .total td{font-weight:700;border:none}
 .status{display:inline-block;padding:.15rem .5rem;border-radius:999px;background:#e4e7eb}
 form{display:inline} button{font-size:1rem;padding:.6rem 1.4rem;border:0;border-radius:6px;cursor:pointer;margin-right:.5rem}
 .pay{background:#2f855a;color:#fff} .expire{background:#c53030;color:#fff}
</style></head><body>
<p class="banner">MOCK PAYMENT - no real money, demo mode (MIDTRANS_MOCK=true)</p>
<h1>FleetLine payment</h1>
<p>Order <code>${orderId}</code> &middot; <span class="status">${p.status}</span></p>
<table><tr><td>Item</td><td>Qty</td><td class="r">Amount</td></tr>${rows}
<tr class="total"><td>Total</td><td></td><td class="r">${idr(p.amount)}</td></tr></table>
<p>Expires at ${escapeHtml(new Date(p.expiresAt).toLocaleString('en-GB', { timeZone: 'Asia/Jakarta' }))} WIB</p>
${buttons}
</body></html>`;
}
