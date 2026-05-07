import { PriceAlert } from '../types';

const ALERTS_KEY = 'apex_price_alerts';

export type AlertTriggerCallback = (alert: PriceAlert, currentPrice: number) => void;

class PriceAlertService {
  private alerts: PriceAlert[];
  private prices: Record<string, number> = {};
  private triggerCallback: AlertTriggerCallback | null = null;

  constructor() {
    const saved = localStorage.getItem(ALERTS_KEY);
    this.alerts = saved ? JSON.parse(saved) : [];
  }

  private save() {
    localStorage.setItem(ALERTS_KEY, JSON.stringify(this.alerts));
  }

  public onTrigger(cb: AlertTriggerCallback) {
    this.triggerCallback = cb;
  }

  public updatePrice(symbol: string, price: number) {
    this.prices[symbol] = price;
    for (const alert of this.alerts) {
      if (alert.triggered || alert.symbol !== symbol) continue;
      const hit =
        (alert.condition === 'above' && price >= alert.targetPrice) ||
        (alert.condition === 'below' && price <= alert.targetPrice);
      if (hit) {
        alert.triggered = true;
        alert.triggeredAt = new Date();
        this.save();
        this.triggerCallback?.(alert, price);
      }
    }
  }

  public getPrice(symbol: string): number | null {
    return this.prices[symbol] ?? null;
  }

  public getPrices(): Record<string, number> {
    return { ...this.prices };
  }

  public addAlert(data: Omit<PriceAlert, 'id' | 'triggered' | 'createdAt'>): PriceAlert {
    const alert: PriceAlert = {
      ...data,
      id: Date.now().toString(),
      triggered: false,
      createdAt: new Date(),
    };
    this.alerts.unshift(alert);
    this.save();
    return alert;
  }

  public removeAlert(id: string) {
    this.alerts = this.alerts.filter(a => a.id !== id);
    this.save();
  }

  public clearTriggered() {
    this.alerts = this.alerts.filter(a => !a.triggered);
    this.save();
  }

  public getAlerts(): PriceAlert[] {
    return [...this.alerts];
  }
}

export const priceAlertService = new PriceAlertService();
