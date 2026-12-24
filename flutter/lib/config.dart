// Built in with --dart-define-from-file=.env.local. None of these are secrets.
const auth0Domain = String.fromEnvironment('AUTH0_DOMAIN');
const auth0ClientId = String.fromEnvironment('AUTH0_CLIENT_ID');
const auth0Audience = String.fromEnvironment('AUTH0_AUDIENCE');
const apiUrl = String.fromEnvironment('API_URL');
const _dbConnection = String.fromEnvironment('AUTH0_DB_CONNECTION');
// The connection that holds the passwords; an empty line in .env.local means the tenant default.
const auth0DbConnection = _dbConnection == ''
    ? 'Username-Password-Authentication'
    : _dbConnection;
