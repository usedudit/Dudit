/**
 * Seed de catálogo para testes.
 *
 * Cria/expande lojas DEMO do marketplace (slug `demo-test-*` e `demo-smart-*`)
 * com uma grande variedade de produtos e serviços, cobrindo as categorias do
 * marketplace. Não altera a loja real do parceiro.
 *
 * - Idempotente: rodar novamente apenas completa o que faltar.
 * - Usa o parceiro das lojas demo existentes (ou o primeiro parceiro ativo).
 *
 * Uso: npx tsx scripts/seed-test-catalog.ts
 */
import "dotenv/config"
import { createClient } from "@supabase/supabase-js"
import crypto from "crypto"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const shortId = () => crypto.randomBytes(4).toString("hex")

const WEEKDAY_HOURS = {
  monday: { enabled: true, from: "08:00", to: "18:00" },
  tuesday: { enabled: true, from: "08:00", to: "18:00" },
  wednesday: { enabled: true, from: "08:00", to: "18:00" },
  thursday: { enabled: true, from: "08:00", to: "18:00" },
  friday: { enabled: true, from: "08:00", to: "18:00" },
  saturday: { enabled: true, from: "08:00", to: "13:00" },
  sunday: { enabled: false, from: "09:00", to: "13:00" },
}

const EXTENDED_HOURS = {
  monday: { enabled: true, from: "07:00", to: "21:00" },
  tuesday: { enabled: true, from: "07:00", to: "21:00" },
  wednesday: { enabled: true, from: "07:00", to: "21:00" },
  thursday: { enabled: true, from: "07:00", to: "21:00" },
  friday: { enabled: true, from: "07:00", to: "21:00" },
  saturday: { enabled: true, from: "08:00", to: "18:00" },
  sunday: { enabled: true, from: "08:00", to: "14:00" },
}

// ─── Categorias do marketplace (resolvidas por nome em runtime) ──────────────
const PRODUCT_CATEGORIES = [
  "Alimentação",
  "Casa",
  "Tecnologia",
  "Moda e Beleza",
  "Saúde",
  "Automotivo",
  "Pets",
  "Outros",
] as const
type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]

const SERVICE_CATEGORIES = [
  "Reformas e Manutenção",
  "Outros Serviços",
  "Assistência Técnica",
  "Profissionais",
  "Beleza e Estética",
] as const
type ServiceCategory = (typeof SERVICE_CATEGORIES)[number]

interface ProductSeed {
  name: string
  price: number
  promo?: number
  brand?: string
  stock?: number
  category: ProductCategory
  tags?: string[]
  description?: string
}

interface ServiceSeed {
  name: string
  price: number
  duration: number
  category: ServiceCategory
  modes?: ("on_site" | "customer_location")[]
  maxKm?: number
  travelMode?: "free" | "flat" | "per_km"
  travelFlatFee?: number
  description?: string
}

interface StoreSeed {
  slug: string
  name: string
  description: string
  rating: number
  hours: Record<string, any>
  city: string
  state: string
  neighborhood: string
  street: string
  number: string
  zipCode: string
  latitude?: number
  longitude?: number
  products?: ProductSeed[]
  services?: ServiceSeed[]
}

// ─── Novas lojas demo de teste ───────────────────────────────────────────────
const NEW_STORES: StoreSeed[] = [
  {
    slug: "demo-test-mercado-bom-preco",
    name: "Mercado Bom Preço",
    description: "Mercado de bairro com hortifruti, padaria, bebidas e itens de cesta básica.",
    rating: 4.7,
    hours: EXTENDED_HOURS,
    city: "Lucélia",
    state: "SP",
    neighborhood: "Centro",
    street: "Rua São Paulo",
    number: "150",
    zipCode: "17780-000",
    latitude: -21.7211,
    longitude: -51.0185,
    products: [
      { name: "Arroz Branco Tipo 1 5kg Camil", price: 27.9, brand: "Camil", stock: 60, category: "Alimentação", tags: ["arroz", "cesta básica"] },
      { name: "Feijão Carioca 1kg Kicaldo", price: 8.49, promo: 7.49, brand: "Kicaldo", stock: 80, category: "Alimentação", tags: ["feijão", "cesta básica"] },
      { name: "Óleo de Soja 900ml Liza", price: 7.29, brand: "Liza", stock: 90, category: "Alimentação", tags: ["óleo"] },
      { name: "Açúcar Refinado 1kg União", price: 4.89, brand: "União", stock: 100, category: "Alimentação", tags: ["açúcar"] },
      { name: "Café Torrado e Moído 500g Pilão", price: 18.9, promo: 16.9, brand: "Pilão", stock: 50, category: "Alimentação", tags: ["café"] },
      { name: "Leite Integral 1L Italac", price: 4.59, brand: "Italac", stock: 120, category: "Alimentação", tags: ["leite"] },
      { name: "Macarrão Espaguete 500g Renata", price: 3.99, brand: "Renata", stock: 70, category: "Alimentação", tags: ["macarrão"] },
      { name: "Farinha de Trigo 1kg Dona Benta", price: 5.49, brand: "Dona Benta", stock: 40, category: "Alimentação", tags: ["farinha"] },
      { name: "Molho de Tomate 340g Heinz", price: 4.29, brand: "Heinz", stock: 65, category: "Alimentação", tags: ["molho", "tomate"] },
      { name: "Sal Refinado 1kg Cisne", price: 2.19, brand: "Cisne", stock: 75, category: "Alimentação", tags: ["sal"] },
      { name: "Refrigerante Coca-Cola 2L", price: 9.99, promo: 8.99, brand: "Coca-Cola", stock: 80, category: "Alimentação", tags: ["refrigerante", "bebida"] },
      { name: "Cerveja Brahma Lata 350ml Pack 12", price: 39.9, brand: "Brahma", stock: 35, category: "Alimentação", tags: ["cerveja", "bebida"] },
      { name: "Água Mineral 1,5L Crystal Pack 6", price: 12.9, brand: "Crystal", stock: 55, category: "Alimentação", tags: ["água", "bebida"] },
      { name: "Suco de Uva Integral 1L Aurora", price: 14.9, brand: "Aurora", stock: 30, category: "Alimentação", tags: ["suco", "bebida"] },
      { name: "Biscoito Recheado Trakinas Chocolate", price: 3.49, brand: "Trakinas", stock: 90, category: "Alimentação", tags: ["biscoito"] },
      { name: "Chocolate ao Leite 90g Lacta", price: 6.99, brand: "Lacta", stock: 60, category: "Alimentação", tags: ["chocolate"] },
      { name: "Pão de Forma Integral 500g Wickbold", price: 8.9, brand: "Wickbold", stock: 25, category: "Alimentação", tags: ["pão"] },
      { name: "Queijo Mussarela Fatiado 200g", price: 12.9, stock: 20, category: "Alimentação", tags: ["queijo", "frios"] },
      { name: "Presunto Cozido Fatiado 200g", price: 11.9, stock: 18, category: "Alimentação", tags: ["presunto", "frios"] },
      { name: "Ovos Brancos Dúzia", price: 9.9, stock: 40, category: "Alimentação", tags: ["ovos"] },
      { name: "Filé de Frango Congelado 1kg", price: 19.9, stock: 22, category: "Alimentação", tags: ["frango", "carne"] },
      { name: "Picanha Bovina Resfriada 1kg", price: 79.9, promo: 69.9, stock: 10, category: "Alimentação", tags: ["carne", "picanha"] },
      { name: "Linguiça Toscana Seara 1kg", price: 22.9, brand: "Seara", stock: 15, category: "Alimentação", tags: ["linguiça", "carne"] },
      { name: "Sorvete Kibon Creme 1,5L", price: 18.9, brand: "Kibon", stock: 20, category: "Alimentação", tags: ["sorvete"] },
    ],
  },
  {
    slug: "demo-test-petshop-amigo-fiel",
    name: "Petshop Amigo Fiel",
    description: "Rações, acessórios, banho e tosa para cães e gatos com atendimento no mesmo dia.",
    rating: 4.9,
    hours: WEEKDAY_HOURS,
    city: "Lucélia",
    state: "SP",
    neighborhood: "Jardim Aeroporto",
    street: "Av. das Acácias",
    number: "320",
    zipCode: "17780-000",
    latitude: -21.7261,
    longitude: -51.0129,
    products: [
      { name: "Ração Golden Fórmula Cães Adultos 15kg", price: 189.9, promo: 169.9, brand: "Golden", stock: 18, category: "Pets", tags: ["ração", "cachorro"] },
      { name: "Ração Golden Fórmula Filhotes 10,1kg", price: 159.9, brand: "Golden", stock: 15, category: "Pets", tags: ["ração", "filhote"] },
      { name: "Ração Whiskas Gatos Adultos 3kg", price: 69.9, brand: "Whiskas", stock: 20, category: "Pets", tags: ["ração", "gato"] },
      { name: "Sachê de Carne para Gatos 85g Pack 6", price: 24.9, brand: "Whiskas", stock: 30, category: "Pets", tags: ["sachê", "gato"] },
      { name: "Petisco Bifinho para Cães 500g", price: 19.9, stock: 40, category: "Pets", tags: ["petisco"] },
      { name: "Ossinho Morder Dental Cães Pequenos", price: 12.9, stock: 35, category: "Pets", tags: ["osso", "brinquedo"] },
      { name: "Coleira Antipulgas Ajustável Média", price: 39.9, stock: 22, category: "Pets", tags: ["coleira"] },
      { name: "Guia Retrátil 5m para Cães até 20kg", price: 59.9, stock: 16, category: "Pets", tags: ["guia", "passeio"] },
      { name: "Cama Pet Redonda Média 60cm", price: 89.9, stock: 10, category: "Pets", tags: ["cama"] },
      { name: "Arranhador para Gatos com Sisal", price: 74.9, stock: 8, category: "Pets", tags: ["arranhador", "gato"] },
      { name: "Areia Sanitária para Gatos 4kg", price: 21.9, stock: 45, category: "Pets", tags: ["areia", "gato"] },
      { name: "Brinquedo Bola com Guizo", price: 9.9, stock: 50, category: "Pets", tags: ["brinquedo"] },
      { name: "Tapete Higiênico 30 unidades", price: 44.9, stock: 25, category: "Pets", tags: ["tapete higiênico"] },
      { name: "Shampoo Neutro para Pets 500ml", price: 27.9, stock: 28, category: "Pets", tags: ["shampoo", "banho"] },
      { name: "Escova de Pelos Dupla Face", price: 18.9, stock: 20, category: "Pets", tags: ["escova"] },
      { name: "Comedouro Inox Duplo 2x500ml", price: 34.9, stock: 18, category: "Pets", tags: ["comedouro"] },
      { name: "Bebedouro Automático Fonte 2L", price: 99.9, stock: 9, category: "Pets", tags: ["bebedouro"] },
      { name: "Caixa Transporte Pet Tamanho M", price: 119.9, stock: 7, category: "Pets", tags: ["transporte"] },
    ],
    services: [
      { name: "Banho para Cães Pequenos", price: 45, duration: 45, category: "Outros Serviços", description: "Banho com shampoo neutro, secagem e perfumação." },
      { name: "Banho para Cães Grandes", price: 75, duration: 60, category: "Outros Serviços", description: "Banho completo para cães de porte grande." },
      { name: "Tosa Higiênica", price: 50, duration: 45, category: "Outros Serviços" },
      { name: "Tosa Completa + Banho", price: 110, duration: 90, category: "Outros Serviços" },
    ],
  },
  {
    slug: "demo-test-techcell",
    name: "TechCell Assistência e Acessórios",
    description: "Smartphones, acessórios e assistência técnica especializada em celulares e notebooks.",
    rating: 4.8,
    hours: WEEKDAY_HOURS,
    city: "Osvaldo Cruz",
    state: "SP",
    neighborhood: "Centro",
    street: "Rua Antônio Alves",
    number: "480",
    zipCode: "17700-000",
    latitude: -21.7961,
    longitude: -50.8795,
    products: [
      { name: "Smartphone Samsung Galaxy A15 128GB", price: 1299, promo: 1149, brand: "Samsung", stock: 12, category: "Tecnologia", tags: ["celular", "smartphone"] },
      { name: "Smartphone Motorola Moto G24 128GB", price: 999, brand: "Motorola", stock: 10, category: "Tecnologia", tags: ["celular", "smartphone"] },
      { name: "Capinha Antichoque Transparente", price: 29.9, stock: 60, category: "Tecnologia", tags: ["capinha"] },
      { name: "Película de Vidro 3D", price: 19.9, stock: 80, category: "Tecnologia", tags: ["película"] },
      { name: "Carregador Turbo 33W USB-C", price: 79.9, stock: 35, category: "Tecnologia", tags: ["carregador"] },
      { name: "Cabo USB-C 2m Reforçado", price: 34.9, stock: 50, category: "Tecnologia", tags: ["cabo"] },
      { name: "Fone Bluetooth TWS com Estojo", price: 149.9, promo: 129.9, stock: 24, category: "Tecnologia", tags: ["fone", "bluetooth"] },
      { name: "Caixa de Som Bluetooth 20W", price: 199.9, stock: 14, category: "Tecnologia", tags: ["caixa de som"] },
      { name: "Smartwatch Fit Pro com Monitor Cardíaco", price: 249.9, stock: 16, category: "Tecnologia", tags: ["smartwatch", "relógio"] },
      { name: "Power Bank 20.000mAh", price: 129.9, stock: 18, category: "Tecnologia", tags: ["power bank"] },
      { name: "Suporte Veicular para Celular", price: 39.9, stock: 30, category: "Tecnologia", tags: ["suporte"] },
      { name: "Mouse Sem Fio Silencioso", price: 59.9, stock: 22, category: "Tecnologia", tags: ["mouse"] },
      { name: "Teclado Mecânico ABNT2", price: 189.9, stock: 11, category: "Tecnologia", tags: ["teclado"] },
      { name: "Webcam Full HD 1080p", price: 149.9, stock: 9, category: "Tecnologia", tags: ["webcam"] },
      { name: "Hub USB-C 6 em 1", price: 129.9, stock: 13, category: "Tecnologia", tags: ["hub", "usb"] },
      { name: "SSD SATA 480GB Kingston", price: 279.9, brand: "Kingston", stock: 8, category: "Tecnologia", tags: ["ssd"] },
      { name: "Pen Drive 64GB SanDisk", price: 44.9, brand: "SanDisk", stock: 26, category: "Tecnologia", tags: ["pen drive"] },
      { name: "Cartão de Memória 128GB Classe 10", price: 69.9, stock: 20, category: "Tecnologia", tags: ["cartão de memória"] },
      { name: "Roteador Wi-Fi 6 Dual Band", price: 349.9, stock: 7, category: "Tecnologia", tags: ["roteador", "wifi"] },
      { name: "Repetidor de Sinal Wi-Fi", price: 119.9, stock: 10, category: "Tecnologia", tags: ["repetidor", "wifi"] },
      { name: "Notebook Lenovo IdeaPad 8GB 256GB", price: 2799, promo: 2599, brand: "Lenovo", stock: 5, category: "Tecnologia", tags: ["notebook"] },
    ],
    services: [
      { name: "Troca de Tela de Celular", price: 280, duration: 90, category: "Assistência Técnica", description: "Substituição de display com garantia de 90 dias." },
      { name: "Troca de Bateria de Celular", price: 150, duration: 60, category: "Assistência Técnica" },
      { name: "Formatação e Backup de Notebook", price: 120, duration: 120, category: "Assistência Técnica" },
      { name: "Limpeza Interna de Notebook", price: 90, duration: 60, category: "Assistência Técnica" },
    ],
  },
  {
    slug: "demo-test-bella-moda",
    name: "Bella Moda e Acessórios",
    description: "Roupas, calçados, bolsas e perfumaria com novidades toda semana.",
    rating: 4.8,
    hours: WEEKDAY_HOURS,
    city: "Tupã",
    state: "SP",
    neighborhood: "Centro",
    street: "Rua dos Ipês",
    number: "210",
    zipCode: "17600-000",
    latitude: -21.9339,
    longitude: -50.5149,
    products: [
      { name: "Camiseta Básica Algodão Premium", price: 49.9, stock: 40, category: "Moda e Beleza", tags: ["camiseta", "roupa"] },
      { name: "Camisa Social Slim Fit", price: 119.9, promo: 99.9, stock: 22, category: "Moda e Beleza", tags: ["camisa", "roupa"] },
      { name: "Calça Jeans Skinny Feminina", price: 139.9, stock: 26, category: "Moda e Beleza", tags: ["calça jeans", "roupa"] },
      { name: "Bermuda Sarja Masculina", price: 89.9, stock: 28, category: "Moda e Beleza", tags: ["bermuda", "roupa"] },
      { name: "Vestido Floral Midi", price: 159.9, stock: 18, category: "Moda e Beleza", tags: ["vestido", "roupa"] },
      { name: "Saia Plissada Midi", price: 99.9, stock: 20, category: "Moda e Beleza", tags: ["saia", "roupa"] },
      { name: "Blusa de Frio Tricô", price: 129.9, stock: 17, category: "Moda e Beleza", tags: ["blusa", "roupa"] },
      { name: "Jaqueta Jeans Oversized", price: 189.9, stock: 12, category: "Moda e Beleza", tags: ["jaqueta", "roupa"] },
      { name: "Tênis Casual Branco", price: 179.9, promo: 159.9, stock: 24, category: "Moda e Beleza", tags: ["tênis", "calçado"] },
      { name: "Sandália Rasteira Couro", price: 89.9, stock: 21, category: "Moda e Beleza", tags: ["sandália", "calçado"] },
      { name: "Bota Cano Curto", price: 229.9, stock: 10, category: "Moda e Beleza", tags: ["bota", "calçado"] },
      { name: "Cinto de Couro Legítimo", price: 69.9, stock: 25, category: "Moda e Beleza", tags: ["cinto", "acessório"] },
      { name: "Bolsa Transversal Pequena", price: 149.9, stock: 14, category: "Moda e Beleza", tags: ["bolsa", "acessório"] },
      { name: "Boné Aba Curva", price: 39.9, stock: 30, category: "Moda e Beleza", tags: ["boné", "acessório"] },
      { name: "Kit 6 Pares de Meia", price: 34.9, stock: 44, category: "Moda e Beleza", tags: ["meia"] },
      { name: "Pijama Conforto Malha", price: 79.9, stock: 19, category: "Moda e Beleza", tags: ["pijama"] },
      { name: "Maiô Praia Sunset", price: 139.9, stock: 11, category: "Moda e Beleza", tags: ["maiô", "praia"] },
      { name: "Óculos de Sol UV400", price: 69.9, stock: 23, category: "Moda e Beleza", tags: ["óculos"] },
      { name: "Relógio de Pulso Feminino", price: 119.9, stock: 13, category: "Moda e Beleza", tags: ["relógio"] },
      { name: "Perfume Floral Feminino 100ml", price: 189.9, promo: 169.9, stock: 15, category: "Moda e Beleza", tags: ["perfume"] },
      { name: "Creme Hidratante Corporal 400ml", price: 44.9, stock: 27, category: "Moda e Beleza", tags: ["creme", "hidratante"] },
      { name: "Batom Matte Longa Duração", price: 29.9, stock: 36, category: "Moda e Beleza", tags: ["batom", "maquiagem"] },
    ],
  },
  {
    slug: "demo-test-casa-decor",
    name: "Casa & Decor Utilidades",
    description: "Utilidades domésticas, cama, mesa, banho e decoração para toda a casa.",
    rating: 4.7,
    hours: WEEKDAY_HOURS,
    city: "Dracena",
    state: "SP",
    neighborhood: "Centro",
    street: "Rua Barão do Rio Branco",
    number: "640",
    zipCode: "17900-000",
    latitude: -21.4819,
    longitude: -51.5325,
    products: [
      { name: "Jogo de Lençol Queen 4 Peças", price: 149.9, stock: 20, category: "Casa", tags: ["lençol", "cama"] },
      { name: "Jogo de Toalhas Banho 5 Peças", price: 99.9, stock: 24, category: "Casa", tags: ["toalha", "banho"] },
      { name: "Cortina Blackout 2,5m", price: 189.9, stock: 12, category: "Casa", tags: ["cortina"] },
      { name: "Tapete Antiderrapante 1,5x1m", price: 79.9, stock: 18, category: "Casa", tags: ["tapete"] },
      { name: "Almofada Decorativa 45cm", price: 39.9, stock: 30, category: "Casa", tags: ["almofada", "decoração"] },
      { name: "Edredom Casal Microfibra", price: 169.9, promo: 149.9, stock: 14, category: "Casa", tags: ["edredom"] },
      { name: "Panela de Pressão 4,5L", price: 119.9, stock: 16, category: "Casa", tags: ["panela"] },
      { name: "Jogo de Panelas Antiaderente 5 Peças", price: 349.9, stock: 9, category: "Casa", tags: ["panela"] },
      { name: "Conjunto de Copos de Vidro 6 Peças", price: 49.9, stock: 26, category: "Casa", tags: ["copos"] },
      { name: "Jogo de Pratos Porcelana 6 Peças", price: 119.9, stock: 15, category: "Casa", tags: ["pratos"] },
      { name: "Faqueiro Inox 24 Peças", price: 159.9, stock: 11, category: "Casa", tags: ["talheres"] },
      { name: "Air Fryer 4L Digital", price: 399.9, promo: 349.9, stock: 10, category: "Casa", tags: ["air fryer", "eletrodoméstico"] },
      { name: "Liquidificador 1200W 12 Velocidades", price: 229.9, stock: 13, category: "Casa", tags: ["liquidificador"] },
      { name: "Cafeteira Elétrica 15 Xícaras", price: 149.9, stock: 16, category: "Casa", tags: ["cafeteira"] },
      { name: "Sanduicheira Grill Antiaderente", price: 119.9, stock: 18, category: "Casa", tags: ["sanduicheira"] },
      { name: "Chaleira Elétrica Inox 1,8L", price: 99.9, stock: 20, category: "Casa", tags: ["chaleira"] },
      { name: "Organizador Multiuso 3 Gavetas", price: 69.9, stock: 22, category: "Casa", tags: ["organizador"] },
      { name: "Lâmpada LED 9W Pack 4", price: 39.9, stock: 40, category: "Casa", tags: ["lâmpada"] },
      { name: "Espelho de Parede 60x80cm", price: 139.9, stock: 8, category: "Casa", tags: ["espelho", "decoração"] },
      { name: "Quadro Decorativo Abstrato", price: 89.9, stock: 12, category: "Casa", tags: ["quadro", "decoração"] },
    ],
  },
  {
    slug: "demo-test-farmacia-vida",
    name: "Farmácia Vida e Saúde",
    description: "Medicamentos, higiene, dermocosméticos e itens de primeiros socorros.",
    rating: 4.9,
    hours: EXTENDED_HOURS,
    city: "Lucélia",
    state: "SP",
    neighborhood: "Centro",
    street: "Av. Brasil",
    number: "1020",
    zipCode: "17780-000",
    latitude: -21.7201,
    longitude: -51.0209,
    products: [
      { name: "Dipirona 500mg 20 Comprimidos", price: 9.9, stock: 60, category: "Saúde", tags: ["medicamento", "dor"] },
      { name: "Paracetamol 750mg 20 Comprimidos", price: 12.9, stock: 55, category: "Saúde", tags: ["medicamento", "febre"] },
      { name: "Ibuprofeno 400mg 20 Comprimidos", price: 15.9, stock: 48, category: "Saúde", tags: ["medicamento"] },
      { name: "Omeprazol 20mg 30 Cápsulas", price: 18.9, stock: 42, category: "Saúde", tags: ["medicamento"] },
      { name: "Vitamina C 1g 30 Comprimidos", price: 24.9, promo: 19.9, stock: 35, category: "Saúde", tags: ["vitamina"] },
      { name: "Vitamina D3 2000UI 60 Cápsulas", price: 39.9, stock: 30, category: "Saúde", tags: ["vitamina"] },
      { name: "Protetor Solar FPS 50 120ml", price: 59.9, stock: 25, category: "Saúde", tags: ["protetor solar"] },
      { name: "Álcool em Gel 70% 500ml", price: 14.9, stock: 70, category: "Saúde", tags: ["álcool", "higiene"] },
      { name: "Máscara Cirúrgica Tripla 50 Unidades", price: 19.9, stock: 40, category: "Saúde", tags: ["máscara"] },
      { name: "Termômetro Digital de Testa", price: 89.9, stock: 15, category: "Saúde", tags: ["termômetro"] },
      { name: "Aparelho de Pressão Digital de Braço", price: 179.9, stock: 10, category: "Saúde", tags: ["pressão"] },
      { name: "Teste Rápido de Gravidez", price: 24.9, stock: 22, category: "Saúde", tags: ["teste"] },
      { name: "Soro Fisiológico 0,9% 500ml", price: 9.9, stock: 50, category: "Saúde", tags: ["soro"] },
      { name: "Curativo Adesivo 40 Unidades", price: 11.9, stock: 45, category: "Saúde", tags: ["curativo"] },
      { name: "Hidratante Corporal 400ml", price: 34.9, stock: 28, category: "Saúde", tags: ["hidratante"] },
      { name: "Escova Dental Macia Pack 2", price: 16.9, stock: 38, category: "Saúde", tags: ["escova dental"] },
    ],
  },
  {
    slug: "demo-test-papelaria-criativa",
    name: "Papelaria Criativa",
    description: "Material escolar, escritório, mochilas e itens de papelaria em geral.",
    rating: 4.8,
    hours: WEEKDAY_HOURS,
    city: "Inúbia Paulista",
    state: "SP",
    neighborhood: "Centro",
    street: "Rua das Palmeiras",
    number: "95",
    zipCode: "17760-000",
    latitude: -21.7695,
    longitude: -50.9621,
    products: [
      { name: "Caderno Universitário 10 Matérias", price: 29.9, stock: 50, category: "Outros", tags: ["caderno", "escolar"] },
      { name: "Caneta Esferográfica Azul Pack 10", price: 12.9, stock: 80, category: "Outros", tags: ["caneta"] },
      { name: "Lápis Preto HB Pack 12", price: 9.9, stock: 70, category: "Outros", tags: ["lápis"] },
      { name: "Borracha Branca Pack 4", price: 6.9, stock: 65, category: "Outros", tags: ["borracha"] },
      { name: "Apontador com Depósito", price: 7.9, stock: 60, category: "Outros", tags: ["apontador"] },
      { name: "Régua 30cm Transparente", price: 5.9, stock: 55, category: "Outros", tags: ["régua"] },
      { name: "Mochila Escolar Reforçada", price: 159.9, promo: 139.9, stock: 18, category: "Outros", tags: ["mochila"] },
      { name: "Estojo Duplo com Zíper", price: 39.9, stock: 24, category: "Outros", tags: ["estojo"] },
      { name: "Cola Branca 500g", price: 14.9, stock: 40, category: "Outros", tags: ["cola"] },
      { name: "Tesoura Escolar Sem Ponta", price: 11.9, stock: 35, category: "Outros", tags: ["tesoura"] },
      { name: "Papel Sulfite A4 500 Folhas", price: 27.9, stock: 30, category: "Outros", tags: ["papel"] },
      { name: "Pasta Catálogo 50 Envelopes", price: 34.9, stock: 20, category: "Outros", tags: ["pasta"] },
      { name: "Marcador Permanente Pack 4", price: 16.9, stock: 32, category: "Outros", tags: ["marcador"] },
      { name: "Giz de Cera 12 Cores", price: 13.9, stock: 28, category: "Outros", tags: ["giz"] },
      { name: "Agenda Escolar 2027", price: 44.9, stock: 22, category: "Outros", tags: ["agenda"] },
      { name: "Cartolina Branca Pack 10", price: 18.9, stock: 26, category: "Outros", tags: ["cartolina"] },
    ],
  },
  {
    slug: "demo-test-academia-force",
    name: "Academia Force Training",
    description: "Musculação, personal trainer, avaliação física e suplementos.",
    rating: 4.8,
    hours: EXTENDED_HOURS,
    city: "Lucélia",
    state: "SP",
    neighborhood: "Vila Rancharia",
    street: "Rua dos Atletas",
    number: "77",
    zipCode: "17780-000",
    latitude: -21.7172,
    longitude: -51.0281,
    products: [
      { name: "Whey Protein Concentrado 900g", price: 149.9, promo: 129.9, stock: 18, category: "Saúde", tags: ["whey", "suplemento"] },
      { name: "Creatina Monohidratada 300g", price: 99.9, stock: 20, category: "Saúde", tags: ["creatina", "suplemento"] },
      { name: "Pré-Treino 300g", price: 89.9, stock: 15, category: "Saúde", tags: ["pré-treino", "suplemento"] },
      { name: "BCAA 200 Cápsulas", price: 79.9, stock: 12, category: "Saúde", tags: ["bcaa", "suplemento"] },
      { name: "Garrafa Térmica 1L", price: 49.9, stock: 25, category: "Saúde", tags: ["garrafa"] },
      { name: "Luva de Treino Antiderrapante", price: 39.9, stock: 22, category: "Saúde", tags: ["luva"] },
      { name: "Kit Elásticos de Resistência", price: 59.9, stock: 20, category: "Saúde", tags: ["elástico"] },
      { name: "Colchonete Yoga 6mm", price: 69.9, stock: 16, category: "Saúde", tags: ["colchonete", "yoga"] },
    ],
    services: [
      { name: "Personal Trainer — Sessão Individual", price: 120, duration: 60, category: "Profissionais", description: "Treino personalizado acompanhado por profissional." },
      { name: "Avaliação Física Completa", price: 80, duration: 45, category: "Profissionais" },
      { name: "Aula de Musculação em Grupo", price: 40, duration: 60, category: "Profissionais" },
      { name: "Aula de Spinning", price: 35, duration: 45, category: "Profissionais" },
      { name: "Plano Mensal Musculação", price: 129, duration: 60, category: "Profissionais" },
    ],
  },
  {
    slug: "demo-test-oficina-express",
    name: "Oficina Express Multimarcas",
    description: "Revisão, freios, suspensão e troca de óleo com atendimento rápido.",
    rating: 4.9,
    hours: WEEKDAY_HOURS,
    city: "Osvaldo Cruz",
    state: "SP",
    neighborhood: "Vila São José",
    street: "Av. dos Mecânicos",
    number: "1310",
    zipCode: "17700-000",
    latitude: -21.7995,
    longitude: -50.8832,
    products: [
      { name: "Óleo Motor 5W30 Sintético 4L", price: 189.9, stock: 24, category: "Automotivo", tags: ["óleo", "motor"] },
      { name: "Filtro de Óleo Universal", price: 39.9, stock: 30, category: "Automotivo", tags: ["filtro"] },
      { name: "Filtro de Ar do Motor", price: 49.9, stock: 26, category: "Automotivo", tags: ["filtro"] },
      { name: "Pastilha de Freio Dianteira", price: 139.9, stock: 18, category: "Automotivo", tags: ["freio"] },
      { name: "Disco de Freio Ventilado Par", price: 329.9, stock: 10, category: "Automotivo", tags: ["freio"] },
      { name: "Vela de Ignição Iridium", price: 59.9, stock: 22, category: "Automotivo", tags: ["vela"] },
      { name: "Bateria Automotiva 60Ah", price: 449.9, stock: 12, category: "Automotivo", tags: ["bateria"] },
      { name: "Pneu Aro 15 185/65 R15", price: 359.9, stock: 16, category: "Automotivo", tags: ["pneu"] },
      { name: "Correia Dentada + Tensor", price: 199.9, stock: 9, category: "Automotivo", tags: ["correia"] },
      { name: "Amortecedor Dianteiro Par", price: 499.9, stock: 6, category: "Automotivo", tags: ["amortecedor", "suspensão"] },
      { name: "Palheta Limpador Par", price: 69.9, stock: 25, category: "Automotivo", tags: ["palheta"] },
      { name: "Lâmpada Automotiva H4 Par", price: 49.9, stock: 30, category: "Automotivo", tags: ["lâmpada"] },
      { name: "Aditivo Radiador 1L", price: 34.9, stock: 20, category: "Automotivo", tags: ["aditivo"] },
      { name: "Fluido de Freio DOT4 500ml", price: 29.9, stock: 24, category: "Automotivo", tags: ["fluido"] },
      { name: "Kit Tapetes Automotivos", price: 89.9, stock: 14, category: "Automotivo", tags: ["tapete"] },
      { name: "Cera Automotiva Líquida 500ml", price: 39.9, stock: 18, category: "Automotivo", tags: ["cera"] },
    ],
    services: [
      { name: "Troca de Óleo e Filtro", price: 120, duration: 45, category: "Reformas e Manutenção", description: "Troca completa com óleo sintético e filtro novo." },
      { name: "Alinhamento e Balanceamento", price: 110, duration: 60, category: "Reformas e Manutenção" },
      { name: "Revisão Geral Completa", price: 249, duration: 120, category: "Reformas e Manutenção" },
      { name: "Reparo de Suspensão", price: 380, duration: 180, category: "Reformas e Manutenção" },
      { name: "Diagnóstico Eletrônico", price: 90, duration: 45, category: "Reformas e Manutenção" },
    ],
  },
  {
    slug: "demo-test-eletro-casa",
    name: "Eletro Casa & Assistência",
    description: "Eletrodomésticos, linha branca e assistência técnica autorizada.",
    rating: 4.6,
    hours: WEEKDAY_HOURS,
    city: "Tupã",
    state: "SP",
    neighborhood: "Vila Industrial",
    street: "Av. dos Eletrodomésticos",
    number: "450",
    zipCode: "17600-000",
    latitude: -21.9361,
    longitude: -50.5178,
    products: [
      { name: "Geladeira Frost Free 375L", price: 2899, promo: 2699, stock: 6, category: "Casa", tags: ["geladeira", "eletrodoméstico"] },
      { name: "Fogão 5 Bocas com Forno", price: 1699, stock: 8, category: "Casa", tags: ["fogão", "eletrodoméstico"] },
      { name: "Micro-ondas 30L Inox", price: 799, stock: 10, category: "Casa", tags: ["micro-ondas"] },
      { name: "Máquina de Lavar 13kg", price: 2199, promo: 1999, stock: 7, category: "Casa", tags: ["máquina de lavar"] },
      { name: "Lava-louças 14 Serviços", price: 2499, stock: 5, category: "Casa", tags: ["lava-louças"] },
      { name: "Ar-condicionado Split 12000 BTUs", price: 1999, stock: 9, category: "Casa", tags: ["ar-condicionado"] },
      { name: "Smart TV 50 Polegadas 4K", price: 2299, promo: 2099, stock: 8, category: "Tecnologia", tags: ["tv", "smart tv"] },
      { name: "Ventilador de Coluna 40cm", price: 199.9, stock: 15, category: "Casa", tags: ["ventilador"] },
      { name: "Purificador de Água", price: 399.9, stock: 12, category: "Casa", tags: ["purificador", "água"] },
      { name: "Coifa de Parede 60cm", price: 699, stock: 6, category: "Casa", tags: ["coifa"] },
      { name: "Cooktop 4 Bocas", price: 899, stock: 7, category: "Casa", tags: ["cooktop"] },
      { name: "Forno Elétrico 45L", price: 549, stock: 9, category: "Casa", tags: ["forno"] },
      { name: "Aspirador de Pó 1400W", price: 349.9, stock: 11, category: "Casa", tags: ["aspirador"] },
      { name: "Ferro de Passar a Vapor", price: 129.9, stock: 18, category: "Casa", tags: ["ferro de passar"] },
      { name: "Secador de Cabelo 2000W", price: 179.9, stock: 14, category: "Moda e Beleza", tags: ["secador"] },
      { name: "Air Fryer 5L Digital", price: 449.9, promo: 399.9, stock: 10, category: "Casa", tags: ["air fryer"] },
    ],
    services: [
      { name: "Instalação de Ar-condicionado Split", price: 350, duration: 180, category: "Assistência Técnica", modes: ["customer_location"], maxKm: 25, travelMode: "free", description: "Instalação completa com suporte e vácuo." },
      { name: "Conserto de Geladeira", price: 250, duration: 120, category: "Assistência Técnica", modes: ["customer_location"], maxKm: 25, travelMode: "free" },
      { name: "Conserto de Máquina de Lavar", price: 220, duration: 120, category: "Assistência Técnica", modes: ["customer_location"], maxKm: 25, travelMode: "flat", travelFlatFee: 30 },
    ],
  },
]

// ─── Reforço nas lojas demo que já existem ────────────────────────────────────
const TOP_UP: Record<string, { products?: ProductSeed[]; services?: ServiceSeed[] }> = {
  "demo-smart-borracharia-lucelia": {
    products: [
      { name: "Pneu Aro 14 175/70 R14 Pirelli", price: 319.9, brand: "Pirelli", category: "Automotivo", tags: ["pneu", "aro 14"] },
      { name: "Pneu Aro 16 205/55 R16 Goodyear", price: 479.9, brand: "Goodyear", category: "Automotivo", tags: ["pneu", "aro 16"] },
      { name: "Pneu Aro 17 225/45 R17 Michelin", price: 699.9, brand: "Michelin", category: "Automotivo", tags: ["pneu", "aro 17"] },
      { name: "Óleo Motor 5W30 Sintético 4L", price: 189.9, category: "Automotivo", tags: ["óleo"] },
      { name: "Palheta Limpador Par", price: 69.9, category: "Automotivo", tags: ["palheta"] },
      { name: "Lâmpada Automotiva H4 Par", price: 49.9, category: "Automotivo", tags: ["lâmpada"] },
    ],
    services: [
      { name: "Balanceamento de Rodas", price: 60, duration: 30, category: "Reformas e Manutenção" },
      { name: "Revisão de Suspensão", price: 180, duration: 90, category: "Reformas e Manutenção" },
    ],
  },
  "demo-smart-autocenter-osvaldo-cruz": {
    products: [
      { name: "Pneu Aro 15 195/60 R15 Continental", price: 399.9, brand: "Continental", category: "Automotivo", tags: ["pneu", "aro 15"] },
      { name: "Pastilha de Freio Dianteira", price: 139.9, category: "Automotivo", tags: ["freio"] },
      { name: "Amortecedor Traseiro Par", price: 459.9, category: "Automotivo", tags: ["amortecedor"] },
      { name: "Correia Dentada + Tensor", price: 199.9, category: "Automotivo", tags: ["correia"] },
      { name: "Óleo Motor 10W40 4L", price: 159.9, category: "Automotivo", tags: ["óleo"] },
      { name: "Filtro de Ar Esportivo", price: 89.9, category: "Automotivo", tags: ["filtro"] },
    ],
    services: [
      { name: "Revisão Completa de Freios", price: 220, duration: 120, category: "Reformas e Manutenção" },
    ],
  },
  "demo-smart-borracharia-inubia": {
    products: [
      { name: "Pneu Aro 13 175/70 R13", price: 279.9, category: "Automotivo", tags: ["pneu", "aro 13"] },
      { name: "Câmara de Ar Aro 14", price: 29.9, category: "Automotivo", tags: ["câmara"] },
      { name: "Pneu Aro 14 185/65 R14", price: 329.9, category: "Automotivo", tags: ["pneu", "aro 14"] },
      { name: "Válvula de Pneu Pack 4", price: 19.9, category: "Automotivo", tags: ["válvula"] },
    ],
    services: [{ name: "Remendo de Pneu", price: 40, duration: 30, category: "Reformas e Manutenção" }],
  },
  "demo-smart-mecanica-dracena": {
    products: [
      { name: "Óleo Motor 5W40 Sintético 4L", price: 219.9, category: "Automotivo", tags: ["óleo"] },
      { name: "Filtro de Combustível", price: 59.9, category: "Automotivo", tags: ["filtro"] },
      { name: "Vela de Ignição Pack 4", price: 89.9, category: "Automotivo", tags: ["vela"] },
      { name: "Correia Alternador", price: 79.9, category: "Automotivo", tags: ["correia"] },
      { name: "Pastilha de Freio Traseira", price: 129.9, category: "Automotivo", tags: ["freio"] },
      { name: "Bomba de Combustível", price: 349.9, category: "Automotivo", tags: ["bomba"] },
    ],
    services: [{ name: "Limpeza de Bicos e Injeção", price: 180, duration: 90, category: "Reformas e Manutenção" }],
  },
  "demo-smart-megapneus-sp": {
    products: [
      { name: "Kit 4 Pneus Aro 16 205/55 R16", price: 1899, promo: 1799, category: "Automotivo", tags: ["pneu", "kit", "aro 16"] },
      { name: "Pneu Aro 17 225/50 R17", price: 689.9, category: "Automotivo", tags: ["pneu", "aro 17"] },
      { name: "Pneu Aro 18 235/45 R18", price: 899.9, category: "Automotivo", tags: ["pneu", "aro 18"] },
      { name: "Pneu Aro 14 185/70 R14", price: 329.9, category: "Automotivo", tags: ["pneu", "aro 14"] },
      { name: "Kit 2 Pneus Aro 15 195/65 R15", price: 739.9, category: "Automotivo", tags: ["pneu", "aro 15"] },
      { name: "Pneu Aro 13 165/70 R13", price: 249.9, category: "Automotivo", tags: ["pneu", "aro 13"] },
    ],
  },
  "demo-smart-autopecas-cwb": {
    products: [
      { name: "Bateria Automotiva 70Ah", price: 529.9, category: "Automotivo", tags: ["bateria"] },
      { name: "Kit 4 Velas de Ignição", price: 99.9, category: "Automotivo", tags: ["vela"] },
      { name: "Filtro de Óleo Premium", price: 44.9, category: "Automotivo", tags: ["filtro"] },
      { name: "Fluido de Freio DOT4", price: 29.9, category: "Automotivo", tags: ["fluido"] },
      { name: "Aditivo Radiador 1L", price: 34.9, category: "Automotivo", tags: ["aditivo"] },
      { name: "Par de Amortecedores Dianteiros", price: 549.9, category: "Automotivo", tags: ["amortecedor"] },
    ],
  },
  "demo-smart-eletrica-bh": {
    products: [
      { name: "Tomada 2P+T 10A Pack 5", price: 49.9, category: "Casa", tags: ["tomada", "elétrica"] },
      { name: "Disjuntor Monopolar 20A", price: 29.9, category: "Casa", tags: ["disjuntor"] },
      { name: "Fio Elétrico 2,5mm 100m", price: 199.9, category: "Casa", tags: ["fio", "elétrica"] },
      { name: "Luminária de Teto LED", price: 89.9, category: "Casa", tags: ["luminária"] },
      { name: "Chuveiro Elétrico 5500W", price: 249.9, promo: 219.9, category: "Casa", tags: ["chuveiro"] },
      { name: "Interruptor Simples Pack 5", price: 39.9, category: "Casa", tags: ["interruptor"] },
      { name: "Extensão Elétrica 5m", price: 59.9, category: "Casa", tags: ["extensão"] },
      { name: "Lâmpada LED 12W Pack 10", price: 89.9, category: "Casa", tags: ["lâmpada"] },
    ],
  },
  "demo-smart-barbearia-lucelia": {
    services: [
      { name: "Corte Masculino Social", price: 40, duration: 30, category: "Beleza e Estética" },
      { name: "Barba com Toalha Quente", price: 35, duration: 30, category: "Beleza e Estética" },
      { name: "Sobrancelha na Navalha", price: 20, duration: 15, category: "Beleza e Estética" },
      { name: "Combo Corte + Barba + Sobrancelha", price: 80, duration: 75, category: "Beleza e Estética" },
    ],
  },
  "demo-smart-hidroja-lucelia": {
    services: [
      { name: "Desentupimento de Pia e Ralo", price: 150, duration: 60, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 30, travelMode: "free" },
      { name: "Instalação de Caixa d'Água", price: 220, duration: 120, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 30, travelMode: "free" },
      { name: "Reparo de Vazamento em Parede", price: 280, duration: 120, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 30, travelMode: "flat", travelFlatFee: 25 },
    ],
  },
  "demo-smart-climafrio-lucelia": {
    services: [
      { name: "Instalação de Ar Split 9000 BTUs", price: 320, duration: 180, category: "Assistência Técnica", modes: ["customer_location"], maxKm: 25, travelMode: "free" },
      { name: "Recarga de Gás R410A", price: 180, duration: 90, category: "Assistência Técnica", modes: ["customer_location"], maxKm: 25, travelMode: "free" },
      { name: "Manutenção Preventiva de Ar Condicionado", price: 130, duration: 60, category: "Assistência Técnica", modes: ["customer_location"], maxKm: 25, travelMode: "free" },
    ],
  },
  "demo-smart-eletrotech-tupa": {
    services: [
      { name: "Instalação de Quadro de Distribuição", price: 380, duration: 180, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 60, travelMode: "flat", travelFlatFee: 35 },
      { name: "Reparo de Curto-circuito", price: 150, duration: 60, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 60, travelMode: "flat", travelFlatFee: 35 },
      { name: "Instalação de Tomadas 220V", price: 90, duration: 45, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 60, travelMode: "flat", travelFlatFee: 35 },
    ],
  },
  "demo-smart-eletrica-lucelia": {
    services: [
      { name: "Instalação de Ventilador de Teto", price: 120, duration: 60, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 25, travelMode: "free" },
      { name: "Troca de Disjuntor", price: 80, duration: 30, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 25, travelMode: "free" },
      { name: "Manutenção de Iluminação", price: 100, duration: 45, category: "Reformas e Manutenção", modes: ["customer_location"], maxKm: 25, travelMode: "free" },
    ],
  },
}

const SERVICE_UNITS = "Sessão"

function buildSku(prefix: string, index: number) {
  return `${prefix}-${String(index + 1).padStart(3, "0")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`
}

function slugPrefix(slug: string) {
  return slug
    .replace(/^demo-(test|smart)-/, "")
    .split("-")
    .map((p) => p.slice(0, 3).toUpperCase())
    .join("")
    .slice(0, 12)
}

async function loadCategoryMaps() {
  const { data: productCats, error: pcErr } = await supabase
    .from("marketplace_product_categories")
    .select("id, name")
  const { data: serviceCats, error: scErr } = await supabase
    .from("marketplace_service_categories")
    .select("id, name")

  if (pcErr) throw new Error(`Erro ao carregar categorias de produto: ${pcErr.message}`)
  if (scErr) throw new Error(`Erro ao carregar categorias de serviço: ${scErr.message}`)

  const productMap = new Map((productCats ?? []).map((c) => [c.name, c.id]))
  const serviceMap = new Map((serviceCats ?? []).map((c) => [c.name, c.id]))

  const missing = PRODUCT_CATEGORIES.filter((c) => !productMap.has(c))
  const missingServices = SERVICE_CATEGORIES.filter((c) => !serviceMap.has(c))
  if (missing.length || missingServices.length) {
    throw new Error(
      `Categorias não encontradas | produtos: ${missing.join(", ") || "-"} | serviços: ${missingServices.join(", ") || "-"}`,
    )
  }
  return { productMap, serviceMap }
}

async function resolveDemoPartnerId() {
  const { data: demoStore } = await supabase
    .from("stores")
    .select("partner_id")
    .like("slug", "demo-%")
    .limit(1)
    .maybeSingle()

  if (demoStore?.partner_id) return demoStore.partner_id as string

  const { data: partners, error } = await supabase
    .from("partners")
    .select("id")
    .eq("is_active", true)
    .limit(1)

  if (error || !partners?.length) {
    throw new Error("Nenhum partner ativo encontrado para vincular as lojas demo.")
  }
  return partners[0].id as string
}

async function ensureStore(
  seed: StoreSeed,
  partnerId: string,
): Promise<{ id: string; created: boolean }> {
  const { data: existing } = await supabase
    .from("stores")
    .select("id")
    .eq("slug", seed.slug)
    .maybeSingle()

  if (existing?.id) {
    await supabase
      .from("stores")
      .update({
        name: seed.name,
        description: seed.description,
        rating: seed.rating,
        opening_hours: seed.hours,
        is_active: true,
        is_showcase_active: true,
      })
      .eq("id", existing.id)
    return { id: existing.id as string, created: false }
  }

  const { data: inserted, error } = await supabase
    .from("stores")
    .insert({
      partner_id: partnerId,
      short_id: shortId(),
      name: seed.name,
      slug: seed.slug,
      description: seed.description,
      rating: seed.rating,
      opening_hours: seed.hours,
      is_active: true,
      is_showcase_active: true,
      is_headquarters: false,
      marketplace_reputation: 0.9,
    })
    .select("id")
    .single()

  if (error || !inserted?.id) {
    throw new Error(`Erro ao criar loja ${seed.slug}: ${error?.message}`)
  }

  const { error: addrError } = await supabase.from("addresses").insert({
    partner_id: partnerId,
    store_id: inserted.id,
    city: seed.city,
    state: seed.state,
    neighborhood: seed.neighborhood,
    street: seed.street,
    number: seed.number,
    zip_code: seed.zipCode,
    country: "Brasil",
    latitude: seed.latitude ?? null,
    longitude: seed.longitude ?? null,
    is_default: false,
  })
  if (addrError) console.error(`  ⚠️ endereço ${seed.slug}: ${addrError.message}`)

  return { id: inserted.id as string, created: true }
}

async function ensureDeliverySettings(storeId: string, partnerId: string) {
  const { data: existing } = await supabase
    .from("delivery_settings")
    .select("id")
    .eq("store_id", storeId)
    .maybeSingle()

  if (existing?.id) return

  const { error } = await supabase.from("delivery_settings").insert({
    partner_id: partnerId,
    store_id: storeId,
    is_delivery_enabled: true,
    is_pickup_enabled: true,
    base_fee: 8,
    included_km: 3,
    extra_km_price: 2,
    max_delivery_km: 20,
    delivery_payer: "customer",
  })
  if (error) console.error(`  ⚠️ delivery settings: ${error.message}`)
}

async function insertProducts(
  storeId: string,
  partnerId: string,
  prefix: string,
  items: ProductSeed[],
  productCats: Map<string, string>,
) {
  const existingNames = new Set<string>()
  const { data: existing } = await supabase
    .from("products")
    .select("name")
    .eq("store_id", storeId)
  for (const row of existing ?? []) existingNames.add(row.name)

  const rows = items
    .filter((item) => !existingNames.has(item.name))
    .map((item, index) => ({
      partner_id: partnerId,
      store_id: storeId,
      name: item.name,
      description:
        item.description ??
        `${item.name}. Produto de demonstração com pronta entrega${item.brand ? ` — marca ${item.brand}` : ""}.`,
      price: item.price,
      promotional_price: item.promo ?? null,
      is_on_promotion: Boolean(item.promo),
      cost_price: Number((item.price * 0.6).toFixed(2)),
      stock_quantity: item.stock ?? 15,
      min_stock: 2,
      max_stock: 200,
      rating: Number((4.2 + Math.random() * 0.8).toFixed(2)),
      status: "ativo",
      show_in_marketplace: true,
      show_price_in_store: true,
      moderation_status: "approved",
      condition: "Novo",
      product_type: "Físico",
      unit: "UN",
      brand: item.brand ?? null,
      sku: buildSku(prefix + "P", index),
      tags: item.tags ?? [],
      marketplace_category_id: productCats.get(item.category) ?? null,
      fulfillment_modes: ["delivery", "pickup"],
      technical_specs: { attributes: [] },
    }))

  if (!rows.length) return 0

  let inserted = 0
  for (let i = 0; i < rows.length; i += 25) {
    const batch = rows.slice(i, i + 25)
    const { error } = await supabase.from("products").insert(batch)
    if (error) {
      console.error(`  ⚠️ produtos (${prefix}): ${error.message}`)
      continue
    }
    inserted += batch.length
  }
  return inserted
}

async function insertServices(
  storeId: string,
  partnerId: string,
  prefix: string,
  items: ServiceSeed[],
  serviceCats: Map<string, string>,
) {
  const existingNames = new Set<string>()
  const { data: existing } = await supabase
    .from("services")
    .select("name")
    .eq("store_id", storeId)
  for (const row of existing ?? []) existingNames.add(row.name)

  const rows = items
    .filter((item) => !existingNames.has(item.name))
    .map((item, index) => {
      const modes = item.modes ?? ["on_site"]
      const customerLocation = modes.includes("customer_location")
      return {
        partner_id: partnerId,
        store_id: storeId,
        name: item.name,
        description: item.description ?? `${item.name}. Serviço de demonstração com agendamento online.`,
        price: item.price,
        cost_price: Number((item.price * 0.4).toFixed(2)),
        duration_minutes: item.duration,
        rating: Number((4.3 + Math.random() * 0.7).toFixed(2)),
        status: "ativo",
        show_in_marketplace: true,
        show_price_in_store: true,
        moderation_status: "approved",
        price_type: "fixed",
        billing_unit: "per_service",
        service_type: "in_person",
        unit: SERVICE_UNITS,
        payment_requirement: "full_payment",
        sku: buildSku(prefix + "S", index),
        marketplace_category_id: serviceCats.get(item.category) ?? null,
        fulfillment_modes: modes,
        service_max_km: customerLocation ? (item.maxKm ?? 20) : null,
        service_travel_fee_mode: customerLocation ? (item.travelMode ?? "free") : null,
        service_travel_flat_fee:
          customerLocation && item.travelMode === "flat" ? (item.travelFlatFee ?? 0) : 0,
        service_enforce_area: customerLocation,
      }
    })

  if (!rows.length) return 0

  let inserted = 0
  for (let i = 0; i < rows.length; i += 25) {
    const batch = rows.slice(i, i + 25)
    const { error } = await supabase.from("services").insert(batch)
    if (error) {
      console.error(`  ⚠️ serviços (${prefix}): ${error.message}`)
      continue
    }
    inserted += batch.length
  }
  return inserted
}

async function main() {
  console.log("🚀 Seed de catálogo de teste iniciado...")

  const partnerId = await resolveDemoPartnerId()
  const { productMap, serviceMap } = await loadCategoryMaps()
  console.log(`🏪 Parceiro demo: ${partnerId}`)

  let storesCreated = 0
  let productsCreated = 0
  let servicesCreated = 0

  for (const store of NEW_STORES) {
    const { id: storeId, created } = await ensureStore(store, partnerId)
    if (created) storesCreated++
    await ensureDeliverySettings(storeId, partnerId)

    const prefix = slugPrefix(store.slug)
    const p = await insertProducts(storeId, partnerId, prefix, store.products ?? [], productMap)
    const s = await insertServices(storeId, partnerId, prefix, store.services ?? [], serviceMap)
    productsCreated += p
    servicesCreated += s

    console.log(
      `  ${created ? "✨ criada" : "↻ existente"} ${store.name}: +${p} produtos, +${s} serviços`,
    )
  }

  // Reforço nas lojas demo já existentes
  for (const [slug, extra] of Object.entries(TOP_UP)) {
    const { data: store } = await supabase.from("stores").select("id, name").eq("slug", slug).maybeSingle()
    if (!store?.id) {
      console.warn(`  ⚠️ loja ${slug} não encontrada, pulando reforço`)
      continue
    }

    const prefix = slugPrefix(slug)
    const p = await insertProducts(store.id, partnerId, prefix, extra.products ?? [], productMap)
    const s = await insertServices(store.id, partnerId, prefix, extra.services ?? [], serviceMap)
    productsCreated += p
    servicesCreated += s

    console.log(`  ↻ ${store.name}: +${p} produtos, +${s} serviços`)
  }

  console.log(
    `\n✅ Concluído! Lojas novas: ${storesCreated} | Produtos novos: ${productsCreated} | Serviços novos: ${servicesCreated}`,
  )
}

main().catch((err) => {
  console.error("Erro fatal no seed:", err)
  process.exit(1)
})
