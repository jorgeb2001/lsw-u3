const { ApolloServer, gql } = require('apollo-server');
const axios = require('axios');

const typeDefs = gql`
type Order {
 id: ID!
 userId: ID!
 productId: ID!
 productName: String
}

type Mutation {
 createOrder(userId: ID!, productId: ID!): Order
}

type Query {
  orders: [Order]
}
`;

let orders = [];

const resolvers = {
  Query: {
    orders: async () => {
      try {
        const response = await axios.post('http://localhost:4001/', {
          query: `
            query {
              users {
                id
                name
              }
            }
          `
        });

        const users = response.data.data.users;

        return orders.map(order => {
          const user = users.find(u => u.id === order.userId);
          return {
            ...order,
            userName: user ? user.name : null
          };
        });
      } catch (error) {
        // Limpiamos el error si falla el servicio de usuarios
        throw new Error(`Error al consultar usuarios: ${error.message}`);
      }
    }
  },

  Mutation: {
    createOrder: async (_, { userId, productId }) => {
      try {
        // 1. Validar usuario (GraphQL)
        const userResponse = await axios.post('http://localhost:4001/', {
          query: `
            query {
              user(id: "${userId}") {
                id
                name
              }
            }
          `
        });

        const user = userResponse.data.data.user;

        if (!user) {
          throw new Error("Usuario no existe");
        }

        // 2. Obtener producto (API REST)
        const productResponse = await axios.get(
          `http://localhost:3001/products/${productId}`
        );

        const product = productResponse.data;

        // 3. Procesar pago (API REST)
        const paymentResponse = await axios.post(
          'http://localhost:3002/pay',
          { amount: product.price }
        );

        if (paymentResponse.data.status !== "success") {
          throw new Error("Error en el pago");
        }

        // 4. Crear orden
        const newOrder = {
          id: (orders.length + 1).toString(),
          userId,
          productId,
          productName: product.name
        };

        orders.push(newOrder);
        return newOrder;

      } catch (error) {
        // AQUI ESTÁ LA MAGIA QUE EVITA EL ERROR CIRCULAR
        // Si el error viene de Axios, extraemos solo lo importante
        if (error.response) {
          throw new Error(`Error del microservicio: ${error.response.status} - ${error.message}`);
        }
        
        // Si es un error manual nuestro (ej. "Usuario no existe"), lo pasamos tal cual
        throw new Error(error.message);
      }
    }
  }
};

const server = new ApolloServer({ typeDefs, resolvers });

server.listen({ port: 4002 }).then(({ url }) => {
 console.log(`Order Service listo en ${url}`);
});