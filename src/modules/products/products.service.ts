import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateProductDto } from "./dto/create-product.dto";
import { UpdateProductDto } from "./dto/update-product.dto";

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(payload: CreateProductDto) {
    const categoryId = payload.categoryId ?? (await this.getDefaultCategoryId());
    const created = await this.prisma.product.create({
      data: {
        title: payload.title,
        slug: payload.slug,
        description: payload.description,
        price: payload.price,
        currency: payload.currency ?? "USD",
        imageUrl: payload.imageUrl,
        categoryId,
        digitalAssetId: payload.digitalAssetId,
        isActive: payload.isActive ?? true,
        ageRange: payload.ageRange,
        featured: payload.featured ?? false
      },
      include: { category: true }
    });

    return this.toPublicProduct(created);
  }

  private async getDefaultCategoryId() {
    const category = await this.prisma.productCategory.findFirst({
      orderBy: { createdAt: "asc" }
    });

    if (!category) {
      throw new NotFoundException("No product category configured");
    }

    return category.id;
  }

  async findAll() {
    const products = await this.prisma.product.findMany({
      where: { isActive: true },
      include: { category: true },
      orderBy: { createdAt: "desc" }
    });

    return products.map((item) => this.toPublicProduct(item));
  }

  async findOneBySlug(slug: string) {
    const product = await this.prisma.product.findUnique({
      where: { slug },
      include: { category: true }
    });
    if (!product) {
      throw new NotFoundException("Product not found");
    }
    return this.toPublicProduct(product);
  }

  async update(id: string, payload: UpdateProductDto) {
    const exists = await this.prisma.product.findUnique({ where: { id } });
    if (!exists) {
      throw new NotFoundException("Product not found");
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        title: payload.title,
        description: payload.description,
        price: payload.price,
        currency: payload.currency,
        imageUrl: payload.imageUrl,
        categoryId: payload.categoryId,
        digitalAssetId: payload.digitalAssetId,
        isActive: payload.isActive,
        ageRange: payload.ageRange,
        featured: payload.featured
      },
      include: { category: true }
    });

    return this.toPublicProduct(updated);
  }

  async remove(id: string) {
    const exists = await this.prisma.product.findUnique({ where: { id } });
    if (!exists) {
      throw new NotFoundException("Product not found");
    }

    await this.prisma.orderItem.deleteMany({ where: { productId: id } });
    await this.prisma.product.delete({ where: { id } });
    return { deleted: true };
  }

  private toPublicProduct(
    product: {
      id: string;
      title: string;
      slug: string;
      description: string;
      price: unknown;
      currency: string;
      imageUrl: string | null;
      ageRange: string | null;
      featured: boolean;
      category: { slug: string };
    }
  ) {
    return {
      id: product.id,
      title: product.title,
      slug: product.slug,
      description: product.description,
      price: Number(product.price),
      currency: product.currency,
      image: product.imageUrl,
      imageUrl: product.imageUrl,
      ageRange: product.ageRange ?? "",
      featured: product.featured,
      category: product.category.slug
    };
  }
}
