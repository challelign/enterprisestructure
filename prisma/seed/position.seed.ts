import { prisma } from "./prisma";

export async function seedPositions(tenantId: string) {
  const positions = [
    {
      code: "IT-OFFICER",
      title: "IT Officer",
      description: "Information Technology Officer",
      grade: "G7",
    },
    {
      code: "HR-OFFICER",
      title: "Human Resource Officer",
      description: "Human Resource Management Officer",
      grade: "G7",
    },
    {
      code: "FIN-OFFICER",
      title: "Finance Officer",
      description: "Finance and Accounting Officer",
      grade: "G7",
    },
  ];

  const createdPositions = [];

  for (const item of positions) {
    const existingPosition = await prisma.position.findFirst({
      where: {
        tenantId,
        code: item.code,
      },
    });

    const position = existingPosition
      ? await prisma.position.update({
          where: { id: existingPosition.id },
          data: {
            title: item.title,
            description: item.description,
            grade: item.grade,
            isActive: true,
            isDeleted: false,
          },
        })
      : await prisma.position.create({
          data: {
            tenantId,
            ...item,
            isActive: true,
            isDeleted: false,
          },
        });

    createdPositions.push(position);
  }

  console.log(`✅ Positions seeded: ${createdPositions.length}`);

  return createdPositions;
}
