// backend/src/config/database.ts
import { Sequelize } from "sequelize";

const sequelize = new Sequelize({
  dialect: "sqlite",
  storage: "./data/database.sqlite",
  logging: process.env.NODE_ENV === "development" ? console.log : false,
});

export default sequelize;
