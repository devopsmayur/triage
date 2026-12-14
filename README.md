# checkout-api

Checkout service for the demo store. `POST /checkout` validates the order and charges the
card through the payment provider.

| Response | Meaning |
| --- | --- |
| 200 | paid |
| 402 | card declined (a normal outcome, not an error) |
| 400 | invalid request |
| 502 | payment provider failure (counts toward the error-rate monitor) |

```bash
npm ci
npm test          # unit tests
npm start         # local server on :3000 with a mock payment provider
```

Monitoring: the `[demo] checkout-api error rate` Datadog monitor alerts on
`checkout_api.errors / checkout_api.requests`.
