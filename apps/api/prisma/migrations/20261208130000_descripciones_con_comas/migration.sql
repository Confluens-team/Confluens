-- Pruebas manuales (08/12/2026): las descripciones del catálogo separan todo con comas, sin "+"
-- ni "·". Solo se cambia una fila si su texto sigue siendo el que cargó el seed: una descripción
-- que alguien editó a mano desde Servicios y precios no se pisa.
UPDATE "Servicio" SET "descripcion" = 'Café, tés, leche, jugo, agua con y sin gas y panificación base', "actualizadoEn" = CURRENT_TIMESTAMP
  WHERE "nombre" = 'Coffee Intermedio' AND "descripcion" = 'Café, tés, leche, jugo, agua con y sin gas + panificación base';
UPDATE "Servicio" SET "descripcion" = 'Café, tés, leche, jugo de naranja, aguas, criollos, medialunas y confitería artesanal', "actualizadoEn" = CURRENT_TIMESTAMP
  WHERE "nombre" = 'Coffee Especial' AND "descripcion" = 'Café, leche, jugo de naranja, aguas, criollos y medialunas + tés + confitería artesanal';
UPDATE "Servicio" SET "descripcion" = 'Café, tés, leche, jugo de naranja, aguas, gaseosas, criollos, medialunas, confitería artesanal, chips en pan de la casa y ensalada de frutas', "actualizadoEn" = CURRENT_TIMESTAMP
  WHERE "nombre" = 'Coffee César Carman' AND "descripcion" = 'Café, leche, jugo de naranja, aguas, criollos, medialunas, tés y confitería artesanal + gaseosas, chips en pan de la casa, ensalada de frutas';
UPDATE "Servicio" SET "descripcion" = 'Tartelets variados, sushi, grignoter, ceviche, tabla de fiambres ahumados, tabla de quesos especiales, pinchos de cerdo, carpaccio de salmón, brusquettas, cazuela de lomo, cazuela de mariscos, toc crema helada. Bebida: gaseosas, saborizadas y agua', "actualizadoEn" = CURRENT_TIMESTAMP
  WHERE "nombre" = 'Lunch / Cocktail — Opción 6' AND "descripcion" = 'Lo de la opción 5 + cazuela de mariscos. Bebida: gaseosas, saborizadas y agua';
UPDATE "Servicio" SET "descripcion" = 'Torre de tomates confitados con muzzarella, roll de pollo con mozzarella y morrones, pavlova. Bebida: gaseosas y aguas. Vinos, champagne y café se cotizan aparte', "actualizadoEn" = CURRENT_TIMESTAMP
  WHERE "nombre" = 'Almuerzo / Cena — Opción 2' AND "descripcion" = 'Torre de tomates confitados con muzzarella · roll de pollo con mozzarella y morrones · pavlova. Bebida: gaseosas y aguas. Vinos, champagne y café se cotizan aparte';
UPDATE "Servicio" SET "descripcion" = 'Tabla de fiambres serranos y quesos, ojo de bife en crocante con mousse de espárragos, pavlova. Bebida: gaseosas y aguas. Vinos, champagne y café se cotizan aparte', "actualizadoEn" = CURRENT_TIMESTAMP
  WHERE "nombre" = 'Almuerzo / Cena — Opción 3' AND "descripcion" = 'Tabla de fiambres serranos y quesos · ojo de bife en crocante con mousse de espárragos · pavlova. Bebida: gaseosas y aguas. Vinos, champagne y café se cotizan aparte';
UPDATE "Servicio" SET "descripcion" = 'Cuchara de mariscos, brusquetas de salmón ahumado, jabalí ahumado, sorrentinos de hongos y lomo César Carman, trifflé Martini helado. Bebida: gaseosas y aguas. Vinos, champagne y café se cotizan aparte', "actualizadoEn" = CURRENT_TIMESTAMP
  WHERE "nombre" = 'Almuerzo / Cena — Opción 4' AND "descripcion" = 'Cuchara de mariscos, brusquetas de salmón ahumado, jabalí ahumado · sorrentinos de hongos y lomo César Carman · trifflé Martini helado. Bebida: gaseosas y aguas. Vinos, champagne y café se cotizan aparte';
