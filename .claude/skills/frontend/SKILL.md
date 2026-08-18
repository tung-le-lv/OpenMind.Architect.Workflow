# Skill: Angular Frontend

**Auto-activates when**: building or modifying Angular components, services, routes, forms, directives, pipes, or any file inside `frontend/src/`.

## Purpose
Write Angular 21+ applications using modern APIs: standalone components (default), signal-based inputs/outputs/queries, `linkedSignal`, `resource`/`httpResource`, Signal Forms, `inject()`, and feature-based folder structure. Match backend FluentValidation rules in the UI, consume typed HTTP services, and keep every component testable in isolation.

---

## Project Structure

```
frontend/src/app/
  core/
    auth/
      auth.service.ts          # Manages tokens, login/logout
      auth.guard.ts            # CanActivateFn
      token.interceptor.ts     # Attaches Bearer token to every request
    errors/
      global-error-handler.ts  # Catches unhandled errors → toast / Sentry
    api/
      api-base-url.token.ts    # InjectionToken<string> for API_BASE_URL
  shared/
    components/                # Reusable dumb components (buttons, cards, etc.)
    pipes/
    models/                    # Shared TypeScript interfaces / enums
  features/
    <bounded-context>/         # One folder per bounded context
      <feature>/
        components/
          <feature>-list/
          <feature>-form/
          <feature>-detail/
        <feature>.service.ts
        <feature>.routes.ts    # Lazy-loaded route with providers
  app.config.ts
  app.routes.ts
```

**Rules:**
- One feature folder per bounded context (matches backend service name).
- Feature routes are always lazy-loaded with `loadComponent` or `loadChildren`.
- No barrel `index.ts` files — import directly from source file.
- Shared components live in `core/` (singleton) or `shared/` (reusable UI).

---

## Component Rules

### Always Standalone (Default in Angular 21)
```typescript
@Component({
  selector: 'app-order-form',
  imports: [MatButtonModule, …],
  templateUrl: './order-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
```
- `standalone: true` is the default since Angular 19 — omit it.
- Never use `NgModule`.
- `ChangeDetectionStrategy.OnPush` on every component.
- `imports` array contains only what the template actually uses.

### Use `inject()` — Never Constructor Injection
```typescript
export class OrderFormComponent {
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);
}
```

### Signal-Based Inputs & Outputs
```typescript
import { input, output, model } from '@angular/core';

export class OrderFormComponent {
  // Signal inputs (read-only signals set by parent)
  readonly orderId = input.required<string>();          // required
  readonly showDetails = input(false);                   // optional with default

  // Signal outputs (EventEmitter replacement)
  readonly saved = output<OrderDto>();                   // emits with saved.emit(order)

  // Model inputs (two-way binding)
  readonly selectedTab = model(0);                       // parent uses [(selectedTab)]

  // Derived state from inputs
  protected readonly label = computed(() => `Order #${this.orderId()}`);
}
```
- Use `input()` / `input.required()` — never `@Input()` decorator.
- Use `output()` — never `@Output()` decorator.
- Use `model()` for two-way binding — replaces `@Input()` + `@Output()` pairs.

### Signal-Based Queries
```typescript
import { viewChild, viewChildren, contentChild, contentChildren } from '@angular/core';

export class OrderListComponent {
  private readonly table = viewChild.required(MatTable);         // ViewChild as signal
  private readonly rows = viewChildren(OrderRowComponent);       // ViewChildren as signal
  private readonly header = contentChild(HeaderDirective);       // ContentChild as signal
}
```

### Signal-Based State
```typescript
// Local component state
protected readonly isLoading = signal(false);
protected readonly orders = signal<OrderSummaryDto[]>([]);
protected readonly error = signal<string | null>(null);

// Derived state
protected readonly isEmpty = computed(() => this.orders().length === 0);

// Dependent writable state — resets when source changes
protected readonly selectedOption = linkedSignal(() => this.options()[0]);

// React to external signal changes (side effects only)
effect(() => {
  if (this.selectedId()) this.loadOrder(this.selectedId()!);
});
```
- Use `signal()` for mutable state.
- Use `computed()` for derived read-only values.
- Use `linkedSignal()` for writable state that depends on other signals.
- Use `effect()` for side effects that react to signal changes.
- Prefer Signals over `BehaviorSubject` for component-local state.

---

## Forms

### Signal Forms (Preferred for new forms — experimental in v21)

Signal Forms use `form()` + `[formField]` from `@angular/forms/signals`:

```typescript
import { signal } from '@angular/core';
import { form, FormField, required, email, minLength, maxLength, min } from '@angular/forms/signals';

interface PlaceOrderData {
  customerId: string;
  totalAmount: number;
  email: string;
}

export class OrderFormComponent {
  protected readonly model = signal<PlaceOrderData>({
    customerId: '',
    totalAmount: 0,
    email: '',
  });

  protected readonly orderForm = form(this.model, (schema) => {
    required(schema.customerId, { message: 'Customer is required' });
    maxLength(schema.customerId, 50);
    required(schema.totalAmount);
    min(schema.totalAmount, 0.01);
    required(schema.email, { message: 'Email is required' });
    email(schema.email, { message: 'Enter a valid email' });
  });

  onSubmit() {
    const data = this.model();
    // send to API
  }
}
```

```html
<form (ngSubmit)="onSubmit()">
  <input type="text" [formField]="orderForm.customerId" />
  @if (orderForm.customerId().errors().length && orderForm.customerId().touched()) {
    <mat-error>{{ orderForm.customerId().errors()[0].message }}</mat-error>
  }
  <input type="number" [formField]="orderForm.totalAmount" />
  <input type="email" [formField]="orderForm.email" />
  <button type="submit">Submit</button>
</form>
```

### Reactive Forms (Fallback — still fully supported)

Use Reactive Forms with typed `FormGroup<T>`:

```typescript
protected readonly form = new FormGroup({
  customerId: new FormControl<string>('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(50)],
  }),
  totalAmount: new FormControl<number>(0, {
    nonNullable: true,
    validators: [Validators.required, Validators.min(0.01)],
  }),
});
```

**Validation rules must mirror backend FluentValidation exactly:**
- `required()` / `Validators.required` → `.NotEmpty()`
- `maxLength(n)` / `Validators.maxLength(n)` → `.MaximumLength(n)`
- `min(n)` / `Validators.min(n)` → `.GreaterThanOrEqualTo(n)`
- `email()` / `Validators.email` → `.EmailAddress()`
- Custom validator for business rules (e.g. future date only)

**Error display pattern (Reactive Forms):**
```html
@if (form.controls.customerId.invalid && form.controls.customerId.touched) {
  <mat-error>{{ getError('customerId') }}</mat-error>
}
```

---

## HTTP Services

### `httpResource` (Preferred for signal-based data fetching)

Use `httpResource` from `@angular/common/http` for declarative, signal-reactive data loading:

```typescript
import { httpResource } from '@angular/common/http';

export class OrderDetailComponent {
  readonly orderId = input.required<string>();

  // Automatically refetches when orderId changes
  protected readonly orderResource = httpResource<OrderDto>(() =>
    `${inject(API_BASE_URL)}/api/v1/orders/${this.orderId()}`
  );
}
```

In the template:
```html
@if (orderResource.isLoading()) {
  <mat-spinner />
} @else if (orderResource.error()) {
  <p>Error loading order</p>
} @else if (orderResource.hasValue()) {
  <app-order-detail [order]="orderResource.value()!" />
}
```

### `resource` (For non-HTTP async operations)

```typescript
import { resource } from '@angular/core';

protected readonly userResource = resource({
  params: () => ({ id: this.userId() }),
  loader: ({ params, abortSignal }) => fetchUser(params, abortSignal),
});
```

### Injectable Service Pattern (For imperative / mutation operations)

```typescript
@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  getOrders(): Observable<OrderSummaryDto[]> {
    return this.http.get<OrderSummaryDto[]>(`${this.baseUrl}/api/v1/orders`);
  }

  placeOrder(request: PlaceOrderRequest): Observable<OrderDto> {
    return this.http.post<OrderDto>(`${this.baseUrl}/api/v1/orders`, request);
  }
}
```

**Rules:**
- Use `httpResource` for read operations that depend on signal inputs.
- Use injectable `HttpClient` services for mutations (POST, PUT, DELETE).
- No raw `string` URLs — always use `API_BASE_URL` token.
- Let the global error interceptor handle HTTP errors — don't `.catch()` in services unless the handler can recover.

---

## Routing

```typescript
// <feature>.routes.ts
export const ORDERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./components/order-list/order-list.component')
      .then(m => m.OrderListComponent),
  },
  {
    path: 'new',
    loadComponent: () => import('./components/order-form/order-form.component')
      .then(m => m.OrderFormComponent),
    canActivate: [authGuard],
  },
  {
    path: ':id',
    loadComponent: () => import('./components/order-detail/order-detail.component')
      .then(m => m.OrderDetailComponent),
  },
];
```

```typescript
// app.routes.ts
export const APP_ROUTES: Routes = [
  { path: 'orders', loadChildren: () => import('./features/ordering/orders.routes').then(r => r.ORDERS_ROUTES) },
  { path: '**', redirectTo: '' },
];
```

---

## State Management

For component-local state: use `signal()`, `computed()`, `linkedSignal()`.

For async data: use `resource()` / `httpResource()`.

For cross-feature shared state (e.g. current user, cart), create a Signal-based service:
```typescript
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly _user = signal<UserDto | null>(null);
  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);

  setUser(user: UserDto) { this._user.set(user); }
  clearUser() { this._user.set(null); }
}
```

Do not use NgRx unless the brief explicitly requires it — Signals + services cover most cases.

---

## Auth

```typescript
// token.interceptor.ts
export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  const authStore = inject(AuthStore);
  const token = localStorage.getItem('access_token');
  if (token) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) inject(Router).navigate(['/login']);
      return throwError(() => error);
    }),
  );
};
```

Register in `app.config.ts`:
```typescript
provideHttpClient(withInterceptors([tokenInterceptor]))
```

---

## Error Handling

```typescript
// global-error-handler.ts
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly snackBar = inject(MatSnackBar);

  handleError(error: unknown): void {
    console.error(error);
    const message = error instanceof HttpErrorResponse
      ? error.error?.detail ?? 'An error occurred'
      : 'Unexpected error';
    this.snackBar.open(message, 'Dismiss', { duration: 5000 });
  }
}
```

Register in `app.config.ts`:
```typescript
{ provide: ErrorHandler, useClass: GlobalErrorHandler }
```

---

## Naming Conventions

| Artefact | Convention | Example |
|---|---|---|
| Component | `kebab-case.component.ts` | `order-form.component.ts` |
| Service | `kebab-case.service.ts` | `order.service.ts` |
| Guard | `kebab-case.guard.ts` | `auth.guard.ts` |
| Interceptor | `kebab-case.interceptor.ts` | `token.interceptor.ts` |
| Pipe | `kebab-case.pipe.ts` | `currency-format.pipe.ts` |
| Routes | `kebab-case.routes.ts` | `orders.routes.ts` |
| Model/DTO | `PascalCase` interface | `OrderSummaryDto` |
| Signal | `camelCase` | `isLoading`, `orders` |
| Store | `PascalCase + Store` | `AuthStore`, `CartStore` |

---

## Do / Don't

| Do | Don't |
|---|---|
| Use `inject()` | Use constructor injection |
| Use `input()` / `input.required()` | Use `@Input()` decorator |
| Use `output()` | Use `@Output()` + `EventEmitter` |
| Use `model()` for two-way binding | Use `@Input()` + `@Output()` pairs |
| Use `viewChild()` / `viewChildren()` | Use `@ViewChild()` decorator |
| Use `signal()` / `linkedSignal()` for state | Use `BehaviorSubject` for simple state |
| Use `httpResource()` for reactive data loading | Manually subscribe in `ngOnInit` |
| Use Signal Forms `form()` for new forms | Start new forms with `FormGroup` |
| `ChangeDetectionStrategy.OnPush` | Default change detection |
| Omit `standalone: true` (it's the default) | Explicitly set `standalone: true` |
| `loadComponent()` for lazy routes | Eager-load feature components |
| Mirror backend validators in the form | Allow silent server-side rejections |
| Type HTTP responses with manually defined DTO interfaces | Use `any` or `unknown` for API responses |
| Log errors via `GlobalErrorHandler` | `console.error` in components |
| Test form validation explicitly | Skip form tests |
