import axios from 'axios';

class ApiClient {
  constructor(private readonly baseUrl: string) {}

  get(path: string) {
    return fetch(this.baseUrl + path);
  }
}

class RootClient {
  private root: string;

  constructor(root: string) {
    this.root = root;
  }

  post(path: string) {
    return fetch(this.root + path, { method: 'POST' });
  }
}

export class OrderService {
  private http = axios.create({ baseURL: '/api' });

  list() {
    return this.http.get('/orders');
  }
}

export const reportClient = new ApiClient('/api/reports');

export function loadDailyReport() {
  return reportClient.get('/daily');
}

export function sendFeedback() {
  return new RootClient('/v2').post('/feedback');
}

const apiInstance = axios.create({ baseURL: '/api' });

export function loadAuditTrail(orderId: string) {
  return apiInstance({ method: 'get', url: `/orders/${orderId}/audit` });
}
