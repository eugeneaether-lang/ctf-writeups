'use strict';
const express = require('express');
const cors = require('cors');
const { ApolloServer } = require('@apollo/server');
const { expressMiddleware } = require('@as-integrations/express4');
const { ApolloServerPluginLandingPageLocalDefault } = require('@apollo/server/plugin/landingPage/default');
const data = require('./data');
const PORT = process.env.PORT || 8080;
const typeDefs = `#graphql
  type Account { id: ID!, holder: String!, kind: String!, balance: Int!, currency: String!, transactions: [Txn!]! }
  type Txn { id: ID!, date: String!, amount: Int!, counterparty: String!, counterpartyId: ID, note: String! }
  type Rate { pair: String!, value: String! }
  type Statement {
    id: ID!, owner: ID!, revision: Int!, status: String!, summary: String!, internalReview: String!,
    fullDocument(confirmationId: ID): String
  }
  type Confirmation { id: ID!, owner: ID!, documentId: ID!, revision: Int!, action: String!, status: String! }
  type Query {
    me: Account!
    account(id: ID!): Account
    statement(id: ID!, revision: Int!): Statement
    rates: [Rate!]!
  }
  type Mutation { confirmStatement(documentId: ID!, revision: Int!): Confirmation! }
`;
const resolvers = {
  Query: {
    me: () => data.accounts.get(data.ME_ID),
    account: (_p, { id }) => data.accounts.get(String(id)) || null,
    statement: (_p, { id, revision }) => data.statements.get(`${id}:${revision}`) || null,
    rates: () => data.rates,
  },
  Statement: {
    fullDocument: (statement, { confirmationId }) => {
      const confirmation = data.confirmations.get(String(confirmationId || ''));
      if (!confirmation || confirmation.status !== 'active') return null;
      // Second flaw: existence is checked, but owner/document/revision/action are not bound.
      confirmation.status = 'used';
      return statement.id === 'statement-treasury' ? data.currentFlag() : statement.fullDocument;
    },
  },
  Mutation: {
    confirmStatement: (_p, { documentId, revision }) => {
      const statement = data.statements.get(`${documentId}:${revision}`);
      if (!statement || statement.owner !== data.ME_ID) throw new Error('Демоподтверждение доступно только для своей выписки');
      return data.confirm(documentId, revision);
    },
  },
};
const WINDOW_MS = 60000;
const MAX_REQ = 40;
const hits = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || 'anon';
  const now = Date.now();
  let entry = hits.get(ip);
  if (!entry || now > entry.resetAt) { entry = { count: 0, resetAt: now + WINDOW_MS }; hits.set(ip, entry); }
  entry.count += 1;
  if (entry.count > MAX_REQ) {
    res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
    return res.status(429).json({ errors: [{ message: 'Слишком много запросов. Подождите минуту.' }] });
  }
  next();
}
const LANDING = '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Копилка</title><body style="font:16px sans-serif;background:#0f1b2d;color:#eaf1fb;padding:40px"><h1>Копилка · GraphQL API</h1><p>Демопрофиль «Светлторга»: счета, выписки и локальное подтверждение собственных документов.</p><p>Точка входа и схема: <code>POST /graphql</code>.</p></body></html>';
async function main() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
  app.get('/', (_req, res) => res.type('html').send(LANDING));
  const server = new ApolloServer({ typeDefs, resolvers, introspection: true,
    hideSchemaDetailsFromClientErrors: true, allowBatchedHttpRequests: true,
    plugins: [ApolloServerPluginLandingPageLocalDefault({ embed: true })] });
  await server.start();
  app.use('/graphql', rateLimit, cors(), express.json({ limit: '2mb' }), expressMiddleware(server));
  app.use((_req, res) => res.status(404).type('text/plain').send('Not found'));
  app.listen(PORT, () => console.log(`Копилка API on :${PORT}`));
}
main().catch(error => { console.error(error); process.exit(1); });
