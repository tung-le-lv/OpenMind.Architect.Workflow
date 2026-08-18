# Skill: Security Audit

**Auto-activates when**: reviewing authentication, authorisation, input validation, secret handling, or preparing for security review.

## Purpose
Ensure all code meets the security standards described in CLAUDE.md and OWASP Top 10.

## Checklist

### Authentication & Authorisation
- [ ] Every non-public endpoint has `[Authorize]` or a policy applied.
- [ ] JWT validation: audience, issuer, expiry are all validated.
- [ ] Refresh tokens are stored hashed (not plaintext).
- [ ] Role/scope claims are validated before accessing resources.
- [ ] CORS policy is not wildcarded in production.

### Input Validation
- [ ] `AbstractValidator<T>` exists for every Command and Query with external input.
- [ ] ValidationBehaviour (MediatR pipeline) is registered and catches all validation errors.
- [ ] No raw user input is ever passed to SQL, shell commands, or file paths.
- [ ] File upload endpoints validate MIME type and size.

### Secrets & Config
- [ ] No API keys, passwords, or connection strings in source code.
- [ ] `dotnet user-secrets` for local development.
- [ ] AWS Secrets Manager references for all deployed secrets.
- [ ] `.env` and `*.local.*` files are in `.gitignore`.

### SQL / Data Access
- [ ] EF Core parameterises all queries — no `FromSqlRaw` with string interpolation.
- [ ] Sensitive fields (passwords, PII) are never logged.
- [ ] Soft delete — rows are marked deleted, not permanently removed without audit.

### API Security
- [ ] Rate limiting applied via YARP gateway.
- [ ] Response headers: `X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy`.
- [ ] No internal service URLs or infrastructure details in error responses.
- [ ] `ProblemDetails` returned on errors — no stack traces in production.

### Dependency Security
- [ ] `dotnet list package --vulnerable` passes with no critical/high findings.
- [ ] NuGet packages are pinned to specific versions in CI.

## Behaviour
- Always run the checklist against any diff touching auth, API endpoints, or DB access.
- Report findings grouped by OWASP category.
- Provide a concrete fix snippet for each critical finding.
