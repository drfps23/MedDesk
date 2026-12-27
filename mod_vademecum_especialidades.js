// ============================================================================
// MÓDULO 10B — mod_vademecum_especialidades.js (V1)
// Catálogo modular e independiente de Medicamentos Habituales y Packs Terapéuticos
// por Especialidad Médica (18 áreas clínicas + Otra) adaptado a RD / LATAM:
// - Separado en su propio archivo para mantener ligero el código principal y
//   permitir ampliar medicamentos por área sin tocar la lógica de la app.
// - Inyecta los fármacos más habituales y packs de consulta de cada especialidad
//   en SpecialtyEngine.PROFILES + agrega un buscador instantáneo dentro de
//   Indicación de Medicamentos.
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API } = window.MedDeskApp;

  const VADEMECUM_BY_SPECIALTY = {
    general: {
      meds: [
        { name: "Acetaminofén (Paracetamol) 500 mg", freq: "1 comp c/8h", days: "por 5 días" },
        { name: "Ibuprofeno 400 mg", freq: "1 comp c/8h con comidas", days: "por 5 días" },
        { name: "Diclofenaco sódico 50 mg", freq: "1 comp c/12h con comidas", days: "por 5 días" },
        { name: "Amoxicilina + Ác. Clavulánico 875/125 mg", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Azitromicina 500 mg", freq: "1 comp c/24h", days: "por 3–5 días" },
        { name: "Cefixima 400 mg", freq: "1 comp c/24h", days: "por 7 días" },
        { name: "Nitrofurantoína 100 mg", freq: "1 cáp c/12h con alimentos", days: "por 5 días" },
        { name: "Loratadina 10 mg (o Cetirizina 10 mg)", freq: "1 comp c/24h", days: "por 7 días" },
        { name: "Omeprazol 20 mg", freq: "1 cáp en ayunas", days: "por 14 días" },
        { name: "Sucralfato 1 g suspensión", freq: "10 mL 1h antes de comidas", days: "por 7 días" },
        { name: "Metoclopramida 10 mg", freq: "1 comp c/8h si náuseas", days: "por 3 días" },
        { name: "Losartán 50 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Metformina 850 mg", freq: "1 comp con cena", days: "uso continuo" },
        { name: "Sales de Rehidratación Oral (SRO)", freq: "1 sobre en 1 L de agua a tolerancia", days: "por 3 días" }
      ],
      packs: [
        {
          label: "Cuadro Gripal / Viral",
          items: [
            "Acetaminofén 500 mg: 1 comprimido cada 8 horas si fiebre o malestar por 5 días.",
            "Loratadina 10 mg: 1 comprimido cada 24 horas por 7 días.",
            "Lavados nasales con solución salina isotónica 2 veces al día y abundante hidratación oral."
          ]
        },
        {
          label: "Faringoamigdalitis Bacteriana",
          items: [
            "Amoxicilina + Ácido Clavulánico 875/125 mg: 1 comprimido cada 12 horas por 7 días.",
            "Ibuprofeno 400 mg: 1 comprimido cada 8 horas con alimentos por 5 días.",
            "Gárgaras con agua tibia y sal 2 veces al día; hidratación abundante."
          ]
        },
        {
          label: "Gastritis / Dispepsia",
          items: [
            "Omeprazol 20 mg: 1 cápsula 30 minutos antes del desayuno por 14 días.",
            "Sucralfato 1 g: 10 mL 1 hora antes de almuerzo y cena por 7 días.",
            "Dieta blanda baja en grasas, picantes, café y cítricos."
          ]
        },
        {
          label: "Infección Urinaria (ITU)",
          items: [
            "Nitrofurantoína 100 mg: 1 cápsula cada 12 horas con alimentos por 5 días.",
            "Fenazopiridina 200 mg: 1 comprimido cada 8 horas por 2 días (puede teñir la orina de naranja).",
            "Aumentar ingesta de agua (2–2.5 L/día) y repetir examen de orina al finalizar."
          ]
        }
      ]
    },

    interna: {
      meds: [
        { name: "Losartán 50 mg / 100 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Valsartán 160 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Amlodipino 5 mg / 10 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Hidroclorotiazida 12.5–25 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Atorvastatina 20 mg / 40 mg", freq: "1 comp en la noche", days: "uso continuo" },
        { name: "Rosuvastatina 20 mg", freq: "1 comp en la noche", days: "uso continuo" },
        { name: "Metformina XR 850–1000 mg", freq: "1 comp con cena (o c/12h)", days: "uso continuo" },
        { name: "Empagliflozina 10 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Ácido Acetilsalicílico 81 mg", freq: "1 comp al mediodía", days: "uso continuo" },
        { name: "Levotiroxina 50 mcg", freq: "1 comp en ayunas estrictas", days: "uso continuo" },
        { name: "Alopurinol 100–300 mg", freq: "1 comp tras almuerzo", days: "uso continuo" },
        { name: "Sulfato Ferroso 325 mg + Ác. Fólico", freq: "1 comp al día con vitamina C", days: "por 90 días" },
        { name: "Esomeprazol 40 mg", freq: "1 comp en ayunas", days: "por 28 días" },
        { name: "Vitamina D3 2000–4000 UI", freq: "1 cápsula con comida principal", days: "por 90 días" }
      ],
      packs: [
        {
          label: "HTA + Dislipidemia",
          items: [
            "Losartán 50 mg: 1 comprimido cada 24 horas en la mañana.",
            "Atorvastatina 20 mg: 1 comprimido cada noche.",
            "Dieta hiposódica (< 2 g sodio/día), caminata 30 min/día y registro semanal de presión arterial."
          ]
        },
        {
          label: "Diabetes Tipo 2 + Nefroprotección",
          items: [
            "Metformina XR 1000 mg: 1 comprimido con la cena.",
            "Empagliflozina 10 mg: 1 comprimido en la mañana.",
            "Control de glucemia capilar, dieta baja en carbohidratos simples y HbA1c en 3 meses."
          ]
        },
        {
          label: "Anemia Ferropénica",
          items: [
            "Sulfato Ferroso (o Hierro Polimaltosado): 1 comprimido diario alejado de lácteos y café por 90 días.",
            "Ácido Fólico 5 mg: 1 comprimido diario por 60 días.",
            "Hemograma y ferritina de control al finalizar el ciclo."
          ]
        }
      ]
    },

    pediatria: {
      meds: [
        { name: "Acetaminofén susp. 120 mg/5 mL (o gotas 100 mg/mL)", freq: "___ mL c/6h si fiebre", days: "por 3–5 días" },
        { name: "Ibuprofeno susp. 100 mg/5 mL", freq: "___ mL c/8h con alimentos", days: "por 3–5 días" },
        { name: "Amoxicilina susp. 250 mg/5 mL", freq: "___ mL c/8h", days: "por 7–10 días" },
        { name: "Amoxicilina/Clavulánico 400/57 mg/5 mL", freq: "___ mL c/12h", days: "por 7–10 días" },
        { name: "Azitromicina susp. 200 mg/5 mL", freq: "___ mL c/24h", days: "por 3–5 días" },
        { name: "Cefdinir / Cefixima susp. 100 mg/5 mL", freq: "___ mL c/24h", days: "por 7 días" },
        { name: "Cetirizina jarabe 5 mg/5 mL", freq: "___ mL c/24h", days: "por 7–14 días" },
        { name: "Desloratadina jarabe 2.5 mg/5 mL", freq: "___ mL c/24h", days: "por 10 días" },
        { name: "Salbutamol aerosol 100 mcg (con aerocámara)", freq: "2 puff c/6–8h", days: "por 5 días" },
        { name: "Prednisolona jarabe 15 mg/5 mL", freq: "___ mL c/24h con desayuno", days: "por 3–5 días" },
        { name: "Sales de Rehidratación Oral (SRO)", freq: "Ofrecer a tolerancia tras cada evacuación", days: "mientras dure diarrea" },
        { name: "Probiótico pediátrico (S. boulardii / L. rhamnosus)", freq: "1 sobre o 5 gotas al día", days: "por 5–7 días" },
        { name: "Sulfato de Zinc jarabe 10–20 mg/5 mL", freq: "___ mL al día", days: "por 10–14 días" },
        { name: "Vitamina D3 gotas 400 UI", freq: "1 gota / dosis diaria", days: "uso continuo" }
      ],
      packs: [
        {
          label: "Infección Respiratoria Alta",
          items: [
            "Lavados nasales con solución salina fisiológica antes de dormir y de alimentarse.",
            "Acetaminofén suspensión: ___ mL cada 6 horas solo si fiebre > 38°C o malestar.",
            "Abundantes líquidos, ambiente ventilado y vigilar signos de alarma respiratoria."
          ]
        },
        {
          label: "Gastroenteritis Aguda (EDA)",
          items: [
            "Sales de Rehidratación Oral (SRO): ofrecer en sorbos pequeños frecuentes tras cada vómito o diarrea.",
            "Probiótico pediátrico: 1 sobre disuelto en agua cada 24 horas por 5 días.",
            "Sulfato de Zinc jarabe: dosis según edad por 10 días. Mantener lactancia/dieta habitual sin jugos azucarados."
          ]
        },
        {
          label: "Otitis Media / Amigdalitis",
          items: [
            "Amoxicilina (o Amoxicilina/Clavulánico) suspensión: ___ mL cada 12 horas por 7–10 días.",
            "Ibuprofeno suspensión 100 mg/5 mL: ___ mL cada 8 horas con alimentos por 4 días."
          ]
        },
        {
          label: "Broncoespasmo / Sibilancias",
          items: [
            "Salbutamol aerosol 100 mcg con aerocámara espaciadora: 2 puff cada 6 horas por 5 días.",
            "Prednisolona jarabe (según peso): ___ mL cada mañana por 3 días.",
            "Acudir a urgencias si hundimiento de costillas, quejido o dificultad para hablar/alimentarse."
          ]
        }
      ]
    },

    ginecologia: {
      meds: [
        { name: "Ácido Fólico 5 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Multivitamínico Prenatal con DHA + Hierro", freq: "1 cápsula diaria tras comida", days: "durante embarazo/lactancia" },
        { name: "Hierro Polimaltosado + Ác. Fólico", freq: "1 comp al día", days: "por 90 días" },
        { name: "Calcio Citrato 500 mg + Vitamina D3", freq: "1 comp al día", days: "por 90 días" },
        { name: "Progesterona micronizada 200 mg", freq: "1 cápsula vía vaginal en la noche", days: "por 14 días" },
        { name: "Clotrimazol óvulos 500 mg (o 100 mg)", freq: "1 óvulo intravaginal en la noche", days: "dosis única / 6 noches" },
        { name: "Fluconazol 150 mg", freq: "1 cápsula vía oral", days: "dosis única (repetir a 72h si severa)" },
        { name: "Metronidazol + Nistatina óvulos", freq: "1 óvulo intravaginal en la noche", days: "por 7–10 noches" },
        { name: "Clindamicina + Ketoconazol óvulos", freq: "1 óvulo intravaginal en la noche", days: "por 7 noches" },
        { name: "Ácido Mefenámico 500 mg", freq: "1 comp c/8h durante menstruación", days: "por 3 días" },
        { name: "Ácido Tranexámico 500 mg", freq: "2 comp c/8h si sangrado abundante", days: "por 3–4 días" },
        { name: "Doxilamina + Piridoxina 10/10 mg", freq: "2 comp al acostarse si náuseas", days: "según necesidad" },
        { name: "Inositol (Mio-inositol 2 g + Ác. Fólico)", freq: "1 sobre c/12h", days: "por 90 días" },
        { name: "Anticonceptivo Oral Combinado (según perfil)", freq: "1 comp diario a la misma hora", days: "ciclos continuos" }
      ],
      packs: [
        {
          label: "Suplementación Prenatal",
          items: [
            "Ácido Fólico 5 mg: 1 comprimido diario.",
            "Multivitamínico Prenatal con Hierro y DHA: 1 cápsula diaria después del almuerzo.",
            "Acudir a control prenatal mensual con laboratorios y sonografía."
          ]
        },
        {
          label: "Vulvovaginitis Candidiásica",
          items: [
            "Fluconazol 150 mg: 1 cápsula vía oral dosis única.",
            "Clotrimazol crema/óvulos: aplicación nocturna según indicación.",
            "Higiene íntima con jabón neutro suave, ropa interior de algodón y evitar duchas vaginales."
          ]
        },
        {
          label: "Vaginosis / Flujo Mixto",
          items: [
            "Metronidazol + Nistatina (o Clindamicina + Ketoconazol) óvulos: 1 óvulo intravaginal cada noche por 7 noches.",
            "Evitar relaciones sexuales y consumo de alcohol durante el tratamiento."
          ]
        },
        {
          label: "Dismenorrea Primaria",
          items: [
            "Ácido Mefenámico 500 mg: 1 comprimido cada 8 horas con alimentos durante los días de dolor (máx 3–4 días).",
            "Calor local en hipogastrio y seguimiento si el dolor no mejora."
          ]
        }
      ]
    },

    cardiologia: {
      meds: [
        { name: "Bisoprolol 2.5 mg / 5 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Carvedilol 6.25 mg / 12.5 mg", freq: "1 comp c/12h con comidas", days: "uso continuo" },
        { name: "Valsartán 160 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Telmisartán 40 mg / 80 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Amlodipino 5 mg / 10 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Rosuvastatina 20 mg / 40 mg", freq: "1 comp en la noche", days: "uso continuo" },
        { name: "Ezetimiba 10 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Ácido Acetilsalicílico 81 mg", freq: "1 comp al mediodía", days: "uso continuo" },
        { name: "Clopidogrel 75 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Apixabán 5 mg (o 2.5 mg)", freq: "1 comp c/12h", days: "uso continuo" },
        { name: "Rivaroxabán 20 mg", freq: "1 comp con la cena", days: "uso continuo" },
        { name: "Furosemida 40 mg", freq: "1 comp en la mañana", days: "según control" },
        { name: "Espironolactona 25 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Dapagliflozina 10 mg", freq: "1 comp en la mañana", days: "uso continuo" }
      ],
      packs: [
        {
          label: "HTA + Prevención Cardiovascular",
          items: [
            "Telmisartán 80 mg (o Valsartán 160 mg): 1 comprimido cada mañana.",
            "Rosuvastatina 20 mg: 1 comprimido cada noche.",
            "Registro diario de presión arterial y frecuencia cardíaca; dieta hiposódica y caminata 30 min/día."
          ]
        },
        {
          label: "Cardiopatía Isquémica Crónica",
          items: [
            "Ácido Acetilsalicílico 81 mg: 1 comprimido al mediodía.",
            "Rosuvastatina 40 mg: 1 comprimido cada noche.",
            "Bisoprolol 5 mg: 1 comprimido cada mañana."
          ]
        },
        {
          label: "Insuficiencia Cardíaca (Base)",
          items: [
            "Dapagliflozina 10 mg: 1 comprimido en la mañana.",
            "Espironolactona 25 mg: 1 comprimido en la mañana.",
            "Control estricto de peso diario (avisar si sube > 2 kg en 3 días) y restricción de sodio."
          ]
        }
      ]
    },

    traumatologia: {
      meds: [
        { name: "Etoricoxib 90 mg / 120 mg", freq: "1 comp al día con comida", days: "por 7 días" },
        { name: "Celecoxib 200 mg", freq: "1 cáp c/12h", days: "por 7 días" },
        { name: "Meloxicam 15 mg", freq: "1 comp al día con comida", days: "por 7 días" },
        { name: "Dexketoprofeno 25 mg", freq: "1 comp c/8h con comida", days: "por 5 días" },
        { name: "Pregabalina 75 mg / 150 mg", freq: "1 cáp en la noche (o c/12h)", days: "por 15–30 días" },
        { name: "Gabapentina 300 mg", freq: "1 cáp en la noche (titular)", days: "por 30 días" },
        { name: "Tiocolchicósido 4 mg", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Ciclobenzaprina 10 mg", freq: "1 comp en la noche", days: "por 7 días" },
        { name: "Tramadol + Paracetamol 37.5/325 mg", freq: "1 comp c/8h si dolor intenso", days: "por 5 días" },
        { name: "Complejo B (B1-B6-B12)", freq: "1 comp al día", days: "por 30 días" },
        { name: "Omeprazol 20 mg (o Esomeprazol 40 mg)", freq: "1 cáp en ayunas", days: "mientras tome AINEs" },
        { name: "Cefadroxilo 500 mg (o Cefalexina 500 mg)", freq: "1 cáp c/12h (o c/6h)", days: "por 7 días" },
        { name: "Enoxaparina 40 mg SC (profilaxis)", freq: "1 jeringa SC c/24h", days: "por 10–14 días" },
        { name: "Vitamina D3 2000 UI + Citrato de Calcio", freq: "1 comp al día", days: "por 60–90 días" }
      ],
      packs: [
        {
          label: "Lumbociatalgia / Dolor Neuropático",
          items: [
            "Etoricoxib 90 mg: 1 comprimido cada 24 horas después de una comida por 7 días.",
            "Pregabalina 75 mg: 1 cápsula cada noche por 15 días.",
            "Omeprazol 20 mg: 1 cápsula en ayunas por 10 días.",
            "Reposo relativo, calor local 15 minutos 2 veces al día y evitar cargas."
          ]
        },
        {
          label: "Contractura Cervical / Lumbar Aguda",
          items: [
            "Celecoxib 200 mg: 1 cápsula cada 12 horas por 5–7 días.",
            "Ciclobenzaprina 10 mg (o Tiocolchicósido 4 mg): 1 dosis cada noche por 7 días.",
            "Medidas de higiene postural y fisioterapia al ceder fase aguda."
          ]
        },
        {
          label: "Postoperatorio Columna / Ortopedia",
          items: [
            "Tramadol + Paracetamol 37.5/325 mg: 1 comprimido cada 8 horas por 5 días.",
            "Etoricoxib 90 mg: 1 comprimido al día por 5 días (con gastroprotección).",
            "Omeprazol 20 mg: 1 cápsula en ayunas por 10 días.",
            "Mantener herida quirúrgica limpia y seca; acudir a curación/control en 7 días."
          ]
        },
        {
          label: "Soporte Óseo / Osteopenia",
          items: [
            "Citrato de Calcio + Vitamina D3: 1 comprimido diario con el almuerzo por 90 días.",
            "Actividad física de fortalecimiento acorde a tolerancia y control de DMO según pauta."
          ]
        }
      ]
    },

    cirugia: {
      meds: [
        { name: "Dexketoprofeno 25 mg", freq: "1 comp c/8h con comidas", days: "por 5 días" },
        { name: "Ketorolaco 10 mg", freq: "1 comp c/8h", days: "por 4 días" },
        { name: "Acetaminofén 500 mg / 1 g", freq: "1 comp c/8h", days: "por 5 días" },
        { name: "Tramadol + Paracetamol 37.5/325 mg", freq: "1 comp c/8h si dolor", days: "por 5 días" },
        { name: "Amoxicilina/Clavulánico 875/125 mg", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Cefadroxilo 500 mg", freq: "1 cáp c/12h", days: "por 7 días" },
        { name: "Ciprofloxacino 500 mg + Metronidazol 500 mg", freq: "c/12h y c/8h respectivamente", days: "por 7 días" },
        { name: "Esomeprazol 40 mg", freq: "1 comp en ayunas", days: "por 14 días" },
        { name: "Ondansetrón 8 mg", freq: "1 comp c/8h si náuseas", days: "por 3 días" },
        { name: "Polietilenglicol 3350 (17 g)", freq: "1 sobre disuelto en agua al día", days: "por 7 días" },
        { name: "Diosmina + Hesperidina 500 mg", freq: "1 comp c/12h", days: "por 14 días" },
        { name: "Enoxaparina 40 mg SC (profilaxis)", freq: "1 jeringa SC c/24h", days: "según riesgo" }
      ],
      packs: [
        {
          label: "Alta Postoperatoria General",
          items: [
            "Dexketoprofeno 25 mg: 1 comprimido cada 8 horas con comidas por 5 días.",
            "Acetaminofén 500 mg: 1 comprimido cada 8 horas alternado si dolor.",
            "Esomeprazol 40 mg: 1 comprimido en ayunas por 7 días.",
            "Dieta blanda baja en grasas, deambulación temprana, herida seca y control en 7 días."
          ]
        },
        {
          label: "Infección de Partes Blandas / Absceso",
          items: [
            "Amoxicilina/Clavulánico 875/125 mg: 1 comprimido cada 12 horas por 7 días.",
            "Dexketoprofeno 25 mg: 1 comprimido cada 8 horas por 5 días.",
            "Curación diaria con solución salina y reevaluación en 72 horas."
          ]
        },
        {
          label: "Enfermedad Hemorroidal Aguda",
          items: [
            "Diosmina + Hesperidina 500 mg: 2 comprimidos cada 12 horas por 4 días, luego 1 cada 12 horas por 10 días.",
            "Polietilenglicol 3350 (17 g): 1 sobre al día para evitar esfuerzo evacuatorio.",
            "Baños de asiento con agua tibia 15 minutos 2 veces al día y dieta rica en fibra."
          ]
        }
      ]
    },

    dermatologia: {
      meds: [
        { name: "Protector Solar FPS 50+ toque seco", freq: "Aplicar en rostro y zonas expuestas c/3h", days: "uso diario permanente" },
        { name: "Limpiador facial syndet suave", freq: "Lavar rostro mañana y noche", days: "uso diario" },
        { name: "Adapaleno 0.1% gel", freq: "Aplicar capa fina nocturna", days: "noches alternas" },
        { name: "Peróxido de Benzoilo 5% gel", freq: "Aplicar puntual en lesiones en la mañana", days: "por 4 semanas" },
        { name: "Clindamicina 1% + Peróxido de Benzoilo gel", freq: "Aplicar en la noche en zonas afectadas", days: "por 6 semanas" },
        { name: "Doxiciclina 100 mg", freq: "1 comp c/12h con abundante agua", days: "por 30 días" },
        { name: "Isotretinoína 20 mg (bajo protocolo)", freq: "1 cáp con comida principal", days: "control mensual con labs" },
        { name: "Mometasona 0.1% crema", freq: "Capa fina 1 vez al día en placas", days: "por 7–10 días" },
        { name: "Hidrocortisona 1% crema", freq: "Aplicar c/12h en rostro/pliegues", days: "por 7 días" },
        { name: "Mupirocina 2% ungüento", freq: "Aplicar c/8h en lesiones impetiginizadas", days: "por 7 días" },
        { name: "Terbinafina 1% crema", freq: "Aplicar c/12h en zona micótica", days: "por 14–21 días" },
        { name: "Ketoconazol 2% champú", freq: "Dejar actuar 5 min 3 veces/semana", days: "por 4 semanas" },
        { name: "Ácido Azelaico 15% gel", freq: "Aplicar en la noche", days: "por 60 días" },
        { name: "Minoxidil 5% solución / espuma", freq: "Aplicar en cuero cabelludo seco c/24h", days: "uso continuo" }
      ],
      packs: [
        {
          label: "Rutina Acné Leve-Moderado",
          items: [
            "MAÑANA: Limpiador facial suave + Hidratante oil-free + Protector Solar FPS 50+ (reaplicar cada 3h).",
            "NOCHE: Limpiador facial + Adapaleno 0.1% gel en capa fina evitando contorno de ojos y labios.",
            "No manipular lesiones y acudir a control en 4 semanas."
          ]
        },
        {
          label: "Dermatitis Atópica / Barrera Cutánea",
          items: [
            "Baño corto con agua tibia usando limpiador syndet sin perfume.",
            "Crema emoliente reparadora con ceramidas 2 veces al día sobre piel húmeda.",
            "Mometasona 0.1% crema solo en placas activas 1 vez al día por 7 días."
          ]
        },
        {
          label: "Melasma / Despigmentación",
          items: [
            "MAÑANA: Antioxidante (Vitamina C) + Protector Solar FPS 50+ con color (óxido de hierro) cada 3 horas.",
            "NOCHE: Ácido Azelaico 15% gel (o despigmentante indicado) en capa fina.",
            "Evitar exposición solar directa y fuentes de calor intenso."
          ]
        }
      ]
    },

    oftalmologia: {
      meds: [
        { name: "Carboximetilcelulosa 0.5% colirio", freq: "1 gota en ambos ojos c/6h", days: "uso continuo" },
        { name: "Hialuronato de Sodio 0.4% sin conservantes", freq: "1 gota en ambos ojos c/4–6h", days: "por 30 días" },
        { name: "Olopatadina 0.2% colirio", freq: "1 gota en ambos ojos c/24h", days: "por 30 días" },
        { name: "Moxifloxacino 0.5% colirio", freq: "1 gota en ojo afectado c/6h", days: "por 7 días" },
        { name: "Tobramicina 0.3% colirio / ungüento", freq: "1 gota c/6h (ungüento nocturno)", days: "por 7 días" },
        { name: "Tobramicina + Dexametasona colirio", freq: "1 gota c/6h (esquema descendente)", days: "por 7–10 días" },
        { name: "Fluorometolona 0.1% colirio", freq: "1 gota c/8h", days: "por 7 días" },
        { name: "Ketorolaco trometamina 0.5% colirio", freq: "1 gota c/8h", days: "por 7 días" },
        { name: "Latanoprost 0.005% colirio", freq: "1 gota en ambos ojos a las 9:00 PM", days: "uso continuo" },
        { name: "Timolol 0.5% colirio", freq: "1 gota en ambos ojos c/12h", days: "uso continuo" },
        { name: "Dorzolamida + Timolol colirio", freq: "1 gota en ambos ojos c/12h", days: "uso continuo" },
        { name: "Toallitas / Espuma de higiene palpebral", freq: "Limpiar borde palpebral mañana y noche", days: "por 30 días" }
      ],
      packs: [
        {
          label: "Ojo Seco / Blefaritis",
          items: [
            "Hialuronato de Sodio 0.4% sin conservantes: 1 gota en ambos ojos cada 4–6 horas.",
            "Compresas tibias 5 minutos en párpados + higiene palpebral nocturna.",
            "Regla 20-20-20 frente a pantallas y evitar aire directo a los ojos."
          ]
        },
        {
          label: "Conjuntivitis Bacteriana",
          items: [
            "Moxifloxacino 0.5% colirio: 1 gota en ojo afectado cada 6 horas por 7 días.",
            "Lágrimas artificiales frías entre dosis (esperar 5 minutos entre gotas). No compartir toallas ni maquillaje."
          ]
        },
        {
          label: "Conjuntivitis Alérgica",
          items: [
            "Olopatadina 0.2% colirio: 1 gota en ambos ojos cada 24 horas por 30 días.",
            "Lágrimas artificiales refrigeradas a demanda y evitar frotar los ojos."
          ]
        }
      ]
    },

    otorrino: {
      meds: [
        { name: "Mometasona spray nasal 50 mcg", freq: "2 disparos por cada fosa nasal c/24h", days: "por 30 días" },
        { name: "Fluticasona furoato spray nasal", freq: "2 disparos por fosa nasal c/24h", days: "por 30 días" },
        { name: "Solución salina hipertónica / isotónica nasal", freq: "Lavados nasales c/12h", days: "por 14 días" },
        { name: "Desloratadina 5 mg (o Bilastina 20 mg)", freq: "1 comp al día", days: "por 14 días" },
        { name: "Montelukast 10 mg", freq: "1 comp en la noche", days: "por 30 días" },
        { name: "Amoxicilina/Clavulánico 875/125 mg", freq: "1 comp c/12h", days: "por 10 días" },
        { name: "Levofloxacino 500 mg", freq: "1 comp c/24h", days: "por 7–10 días" },
        { name: "Ciprofloxacino + Dexametasona gotas óticas", freq: "4 gotas en oído afectado c/12h", days: "por 7 días" },
        { name: "Betahistina 24 mg", freq: "1 comp c/12h con comidas", days: "por 30 días" },
        { name: "Dimenhidrinato 50 mg", freq: "1 comp c/8h si vértigo/náuseas", days: "por 3 días" },
        { name: "Prednisona 20 mg", freq: "Esquema corto matutino", days: "por 5 días" },
        { name: "Oximetazolina 0.05% spray nasal", freq: "1–2 disparos c/12h (MÁX 3 DÍAS)", days: "máx 3 días" }
      ],
      packs: [
        {
          label: "Rinitis Alérgica",
          items: [
            "Lavados nasales con solución salina isotónica mañana y noche.",
            "Mometasona spray nasal 50 mcg: 2 disparos por cada fosa nasal cada mañana por 30 días.",
            "Desloratadina 5 mg: 1 comprimido diario por 15 días."
          ]
        },
        {
          label: "Sinusitis Bacteriana Aguda",
          items: [
            "Amoxicilina/Clavulánico 875/125 mg: 1 comprimido cada 12 horas por 10 días.",
            "Lavados nasales abundantes + Mometasona spray nasal 2 disparos c/12h por 14 días.",
            "Ibuprofeno 400 mg cada 8 horas si dolor facial por 5 días."
          ]
        },
        {
          label: "Otitis Externa Aguda",
          items: [
            "Ciprofloxacino + Dexametasona gotas óticas: 4 gotas en oído afectado cada 12 horas por 7 días.",
            "Analgésico oral si dolor. Evitar entrada de agua al oído durante el baño y no usar hisopos."
          ]
        }
      ]
    },

    urologia: {
      meds: [
        { name: "Tamsulosina 0.4 mg", freq: "1 cáp después de la cena", days: "uso continuo" },
        { name: "Dutasterida + Tamsulosina 0.5/0.4 mg", freq: "1 cáp al día tras comida", days: "uso continuo" },
        { name: "Mirabegrón 50 mg (o Solifenacina 5 mg)", freq: "1 comp al día", days: "por 30 días" },
        { name: "Ciprofloxacino 500 mg", freq: "1 comp c/12h", days: "por 7–14 días" },
        { name: "Levofloxacino 500 mg", freq: "1 comp c/24h", days: "por 7–14 días" },
        { name: "Fosfomicina trometamol 3 g", freq: "1 sobre disuelto en agua al acostarse", days: "dosis única" },
        { name: "Nitrofurantoína 100 mg", freq: "1 cáp c/12h con comidas", days: "por 5–7 días" },
        { name: "Fenazopiridina 200 mg", freq: "1 comp c/8h", days: "por 2 días" },
        { name: "Citrato de Potasio 10 mEq", freq: "1 comp c/12h con comidas", days: "por 60 días" },
        { name: "Tadalafilo 5 mg (o 20 mg a demanda)", freq: "1 comp al día", days: "por 30 días" },
        { name: "Dexketoprofeno 25 mg", freq: "1 comp c/8h si cólico", days: "por 5 días" },
        { name: "Extracto de Serenoa repens 320 mg", freq: "1 cáp al día", days: "por 60 días" }
      ],
      packs: [
        {
          label: "HPB / Síntomas Prostáticos",
          items: [
            "Tamsulosina 0.4 mg: 1 cápsula cada noche después de la cena (evitar levantarse bruscamente los primeros días).",
            "Reducir líquidos y cafeína después de las 7:00 PM; control con PSA y ecografía."
          ]
        },
        {
          label: "Cólico Nefrítico / Terapia Expulsiva",
          items: [
            "Tamsulosina 0.4 mg: 1 cápsula cada noche por 15 días.",
            "Dexketoprofeno 25 mg: 1 comprimido cada 8 horas con comidas por 5 días.",
            "Hidratación oral abundante (2.5 L/día) y acudir a emergencias si fiebre o dolor intratable."
          ]
        },
        {
          label: "Prostatitis / ITU Complicada",
          items: [
            "Levofloxacino 500 mg: 1 comprimido cada 24 horas por 14 días (ajustar según urocultivo).",
            "Dexketoprofeno 25 mg cada 8 horas por 5 días + abundante hidratación."
          ]
        }
      ]
    },

    gastro: {
      meds: [
        { name: "Esomeprazol 40 mg", freq: "1 comp 30 min antes del desayuno", days: "por 28 días" },
        { name: "Pantoprazol 40 mg", freq: "1 comp en ayunas", days: "por 28 días" },
        { name: "Dexlansoprazol 60 mg", freq: "1 cáp al día", days: "por 28 días" },
        { name: "Alginato de Sodio suspensión", freq: "10 mL tras comidas y al acostarse", days: "por 14 días" },
        { name: "Sucralfato 1 g", freq: "10 mL 1h antes de comidas", days: "por 14 días" },
        { name: "Trimebutina 200 mg", freq: "1 comp c/8h antes de comidas", days: "por 21 días" },
        { name: "Pinaverio bromuro 100 mg", freq: "1 comp c/12h con comidas", days: "por 21 días" },
        { name: "Rifaximina 550 mg", freq: "1 comp c/8h", days: "por 14 días" },
        { name: "Polietilenglicol 3350 (17 g)", freq: "1 sobre disuelto en agua al día", days: "por 14 días" },
        { name: "Probiótico digestivo (Bifidobacterium / S. boulardii)", freq: "1 cáp al día", days: "por 14–30 días" },
        { name: "Ácido Ursodesoxicólico 300 mg", freq: "1 cáp c/12h con comidas", days: "por 60 días" },
        { name: "Simeticona 125 mg", freq: "1 cáp tras comidas si distensión", days: "por 10 días" }
      ],
      packs: [
        {
          label: "ERGE / Reflujo Gastroesofágico",
          items: [
            "Esomeprazol 40 mg: 1 comprimido 30 minutos antes del desayuno por 4 semanas.",
            "Alginato de Sodio: 10 mL después de la cena y al acostarse por 14 días.",
            "Cenar 3h antes de acostarse, elevar cabecera 15 cm y evitar café, grasas, picantes y alcohol."
          ]
        },
        {
          label: "Síndrome de Intestino Irritable",
          items: [
            "Trimebutina 200 mg (o Pinaverio 100 mg): 1 comprimido antes de comidas por 21 días.",
            "Probiótico digestivo: 1 cápsula al día por 30 días.",
            "Dieta baja en FODMAPs (reducir lácteos, granos, gaseosas) y buena hidratación."
          ]
        },
        {
          label: "Estreñimiento Crónico",
          items: [
            "Polietilenglicol 3350 (17 g): 1 sobre disuelto en 1 vaso de agua cada mañana por 14 días.",
            "Aumentar fibra soluble (frutas, avena, chía), 2.5 L de agua diarios y caminata diaria."
          ]
        }
      ]
    },

    endocrino: {
      meds: [
        { name: "Levotiroxina 25 / 50 / 75 / 100 mcg", freq: "1 comp en ayunas estrictas (45 min antes)", days: "uso continuo" },
        { name: "Metimazol 5 mg / 10 mg", freq: "1 comp c/12h o c/24h", days: "control con perfil tiroideo" },
        { name: "Metformina XR 1000 mg", freq: "1 comp con la cena (o c/12h)", days: "uso continuo" },
        { name: "Empagliflozina 10 mg / 25 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Dapagliflozina 10 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Sitagliptina + Metformina 50/1000 mg", freq: "1 comp c/12h con comidas", days: "uso continuo" },
        { name: "Semaglutida SC (según titulación)", freq: "1 aplicación SC semanal", days: "control mensual" },
        { name: "Insulina Glargina 100 UI/mL", freq: "___ UI SC a la misma hora cada noche", days: "uso continuo" },
        { name: "Vitamina D3 4000 UI (o 50,000 UI semanal)", freq: "1 cáp diaria / semanal", days: "por 8–12 semanas" },
        { name: "Citrato de Calcio + Vitamina D3", freq: "1 comp al día con comida", days: "uso continuo" },
        { name: "Alendronato 70 mg (osteoporosis)", freq: "1 comp 1 vez/semana en ayunas (no acostarse 30 min)", days: "uso continuo" },
        { name: "Rosuvastatina 20 mg", freq: "1 comp en la noche", days: "uso continuo" }
      ],
      packs: [
        {
          label: "Control Hipotiroidismo",
          items: [
            "Levotiroxina ___ mcg: 1 comprimido diario en ayunas solo con agua, esperar 45 minutos para desayunar o tomar café.",
            "Control de TSH y T4 libre en 6–8 semanas."
          ]
        },
        {
          label: "Diabetes Tipo 2 Combinado",
          items: [
            "Metformina XR 1000 mg: 1 comprimido con la cena.",
            "Empagliflozina 10 mg: 1 comprimido cada mañana.",
            "Automonitoreo glucémico, plan nutricional y control de HbA1c en 3 meses."
          ]
        },
        {
          label: "Déficit Vitamina D + Hueso",
          items: [
            "Vitamina D3 50,000 UI: 1 cápsula 1 vez por semana durante 8 semanas, luego mantenimiento 2000 UI/día.",
            "Citrato de Calcio 500 mg: 1 comprimido al día con comidas."
          ]
        }
      ]
    },

    neumologia: {
      meds: [
        { name: "Budesonida + Formoterol 160/4.5 mcg", freq: "1 inhalación c/12h (enjuagar boca)", days: "por 30 días" },
        { name: "Fluticasona + Salmeterol 250/50 mcg", freq: "1 inhalación c/12h", days: "por 30 días" },
        { name: "Salbutamol 100 mcg inhalador", freq: "2 puff c/6h si disnea o sibilancias", days: "rescate" },
        { name: "Tiotropio 18 mcg / 2.5 mcg", freq: "1 dosis cada 24 horas", days: "uso continuo" },
        { name: "Bromuro de Ipratropio + Salbutamol inhalador", freq: "2 puff c/6–8h", days: "por 7 días" },
        { name: "Montelukast 10 mg", freq: "1 comp en la noche", days: "por 30 días" },
        { name: "Prednisona 20 mg", freq: "2 comp en la mañana con desayuno", days: "por 5 días" },
        { name: "Acetilcisteína 600 mg", freq: "1 sobre disuelto en agua al día", days: "por 10 días" },
        { name: "Amoxicilina/Clavulánico 875/125 mg", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Azitromicina 500 mg", freq: "1 comp c/24h", days: "por 5 días" },
        { name: "Levofloxacino 750 mg", freq: "1 comp c/24h", days: "por 5–7 días" },
        { name: "Mometasona spray nasal 50 mcg", freq: "2 disparos c/24h (vía aérea unificada)", days: "por 30 días" }
      ],
      packs: [
        {
          label: "Control de Asma Bronquial",
          items: [
            "Budesonida + Formoterol 160/4.5 mcg: 1 inhalación cada 12 horas (enjuagar la boca después).",
            "Montelukast 10 mg: 1 comprimido cada noche por 30 días.",
            "Evitar humo de tabaco, polvo doméstico y aerosoles; control con espirometría."
          ]
        },
        {
          label: "Exacerbación Bronquial Aguda",
          items: [
            "Prednisona 20 mg: 2 comprimidos juntos con el desayuno por 5 días.",
            "Salbutamol + Ipratropio inhalador: 2 puff cada 6 horas por 5 días.",
            "Acetilcisteína 600 mg: 1 sobre diario por 7 días."
          ]
        },
        {
          label: "Mantenimiento EPOC",
          items: [
            "Tiotropio (LAMA) o terapia dual LAMA/LABA: 1 inhalación diaria fija.",
            "Cesación tabáquica estricta, vacunación antigripal/antineumocócica y rehabilitación pulmonar."
          ]
        }
      ]
    },

    neurologia: {
      meds: [
        { name: "Sumatriptán 50 mg (o Eletriptán 40 mg)", freq: "1 comp al inicio de la migraña", days: "rescate (máx 2/día)" },
        { name: "Naproxeno sódico 550 mg", freq: "1 comp al inicio de crisis (máx c/12h)", days: "rescate" },
        { name: "Topiramato 25–50 mg", freq: "1 comp en la noche (titular)", days: "uso continuo" },
        { name: "Propranolol 40 mg", freq: "1/2 a 1 comp c/12h", days: "uso continuo" },
        { name: "Amitriptilina 25 mg", freq: "1/2 a 1 comp en la noche", days: "por 30 días" },
        { name: "Pregabalina 75 mg / 150 mg", freq: "1 cáp c/12h o en la noche", days: "por 30 días" },
        { name: "Duloxetina 30 mg / 60 mg", freq: "1 cáp en la mañana", days: "uso continuo" },
        { name: "Levetiracetam 500 mg", freq: "1 comp c/12h", days: "uso continuo" },
        { name: "Ácido Valproico 500 mg", freq: "1 comp c/12h", days: "uso continuo" },
        { name: "Citicolina 500 mg", freq: "1 comp c/12h", days: "por 30–60 días" },
        { name: "Betahistina 24 mg", freq: "1 comp c/12h", days: "por 30 días" },
        { name: "Complejo B + Ácido Alfa Lipoico 600 mg", freq: "1 comp en ayunas", days: "por 60 días" }
      ],
      packs: [
        {
          label: "Manejo de Migraña",
          items: [
            "Crisis aguda: Sumatriptán 50 mg (o Naproxeno 550 mg) al inicio de la cefalea.",
            "Llevar diario de migrañas, hidratación adecuada, horarios regulares de sueño y evitar ayunos."
          ]
        },
        {
          label: "Dolor Neuropático / Neuropatía",
          items: [
            "Pregabalina 75 mg: 1 cápsula cada noche los primeros 7 días, luego evaluar ajuste.",
            "Ácido Alfa Lipoico 600 mg + Complejo B: 1 dosis diaria por 60 días."
          ]
        },
        {
          label: "Síndrome Vertiginoso",
          items: [
            "Betahistina 24 mg: 1 comprimido cada 12 horas con comidas por 30 días.",
            "Evitar cambios bruscos de postura y acudir a reevaluación neurológica."
          ]
        }
      ]
    },

    psiquiatria: {
      meds: [
        { name: "Sertralina 50 mg / 100 mg", freq: "1 comp tras desayuno", days: "uso continuo (control 30d)" },
        { name: "Escitalopram 10 mg / 20 mg", freq: "1 comp en la mañana", days: "uso continuo (control 30d)" },
        { name: "Fluoxetina 20 mg", freq: "1 cáp en la mañana", days: "uso continuo" },
        { name: "Venlafaxina XR 75 mg / 150 mg", freq: "1 cáp con el desayuno", days: "uso continuo" },
        { name: "Duloxetina 60 mg", freq: "1 cáp en la mañana", days: "uso continuo" },
        { name: "Bupropión XL 150 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Mirtazapina 15 mg / 30 mg", freq: "1 comp al acostarse", days: "uso continuo" },
        { name: "Trazodona 50 mg", freq: "1/2 a 1 comp 30 min antes de dormir", days: "por 30 días" },
        { name: "Quetiapina 25 mg / 50 mg", freq: "1 comp 30 min antes de dormir", days: "por 30 días" },
        { name: "Melatonina 3–5 mg", freq: "1 comp 45 min antes de dormir", days: "por 30 días" },
        { name: "Clonazepam 0.5 mg (uso controlado)", freq: "Según esquema indicado (no suspender abruptamente)", days: "corto plazo" },
        { name: "Lamotrigina 25–100 mg", freq: "Titulación progresiva según pauta", days: "uso continuo" }
      ],
      packs: [
        {
          label: "Ansiedad Generalizada",
          items: [
            "Escitalopram 10 mg: 1/2 comprimido diario por 5 días, luego 1 comprimido diario en la mañana.",
            "Respiración diafragmática 10 min/día, reducir cafeína y seguimiento en 3 semanas."
          ]
        },
        {
          label: "Episodio Depresivo",
          items: [
            "Sertralina 50 mg: 1/2 comprimido tras desayuno por 5 días, luego 1 comprimido diario.",
            "Activación conductual gradual, psicoterapia y control en 3–4 semanas (no suspender bruscamente)."
          ]
        },
        {
          label: "Insomnio + Higiene del Sueño",
          items: [
            "Melatonina 3–5 mg (o Trazodona 50 mg según criterio): 45 minutos antes de acostarse.",
            "Horarios fijos para dormir/despertar, cero pantallas 1h antes y sin cafeína después de las 2:00 PM."
          ]
        }
      ]
    },

    fisiatria: {
      meds: [
        { name: "Celecoxib 200 mg", freq: "1 cáp c/12h", days: "por 7 días" },
        { name: "Etoricoxib 90 mg", freq: "1 comp al día con comida", days: "por 7 días" },
        { name: "Ciclobenzaprina 10 mg", freq: "1 comp en la noche", days: "por 7 días" },
        { name: "Tizanidina 2 mg / 4 mg", freq: "1 comp en la noche", days: "por 10 días" },
        { name: "Pregabalina 75 mg", freq: "1 cáp en la noche", days: "por 30 días" },
        { name: "Diclofenaco gel tópico 1–2%", freq: "Aplicar con masaje suave c/8h", days: "por 10 días" },
        { name: "Lidocaína parche tópico 5%", freq: "Aplicar 12h sobre zona dolorosa (descansar 12h)", days: "por 14 días" },
        { name: "Complejo B + Ácido Tióctico", freq: "1 comp diario", days: "por 30 días" },
        { name: "Colágeno Hidrolizado + Magnesio", freq: "1 sobre al día", days: "por 60 días" },
        { name: "Omeprazol 20 mg", freq: "1 cáp en ayunas", days: "mientras tome AINEs" }
      ],
      packs: [
        {
          label: "Dolor Miofascial / Rehabilitación",
          items: [
            "Diclofenaco gel tópico: aplicar 3 veces al día con masaje suave en zona dolorosa.",
            "Ciclobenzaprina 10 mg: 1 comprimido en la noche por 7 días.",
            "Compresas tibias 15 minutos antes de realizar estiramientos diarios."
          ]
        },
        {
          label: "Tendinopatía / Sobrecarga",
          items: [
            "Celecoxib 200 mg: 1 cápsula cada 12 horas por 5 días.",
            "Crioterapia (hielo protegido) 15 minutos 2 veces al día y plan progresivo de ejercicios excéntricos."
          ]
        }
      ]
    },

    nutricion: {
      meds: [
        { name: "Omega 3 (EPA/DHA) 1000 mg", freq: "1–2 cápsulas con comida principal", days: "por 60–90 días" },
        { name: "Vitamina D3 2000–4000 UI", freq: "1 cápsula con almuerzo", days: "por 90 días" },
        { name: "Citrato de Magnesio 400 mg", freq: "1 cápsula en la noche", days: "por 60 días" },
        { name: "Probiótico multicepa", freq: "1 cápsula diaria", days: "por 30 días" },
        { name: "Fibra soluble (Psyllium Husk)", freq: "1 cucharada en abundante agua antes de cena", days: "por 30 días" },
        { name: "Vitamina B12 (Metilcobalamina 1000 mcg)", freq: "1 comp sublingual al día", days: "por 60 días" },
        { name: "Proteína aislada (suero o vegetal) 25–30 g", freq: "1 porción post-entrenamiento o merienda", days: "según requerimiento" },
        { name: "Creatina Monohidratada 5 g", freq: "1 medida diaria disuelta en agua", days: "por 60 días" },
        { name: "Hierro Bisglicinato 25 mg", freq: "1 cáp al día con fruta cítrica", days: "por 60 días" },
        { name: "Zinc Quelado 15–30 mg", freq: "1 cáp tras comida", days: "por 30 días" }
      ],
      packs: [
        {
          label: "Hábitos Base Saludables",
          items: [
            "Hidratación mínima: 2 a 2.5 litros de agua al día.",
            "Plato equilibrado: 1/2 vegetales, 1/4 proteína magra y 1/4 carbohidrato complejo.",
            "Actividad física combinada (fuerza + caminata) 4 veces por semana."
          ]
        },
        {
          label: "Suplementación Metabólica Base",
          items: [
            "Omega 3 (1000 mg): 1 cápsula con almuerzo por 60 días.",
            "Vitamina D3 2000 UI: 1 cápsula diaria con comida principal por 90 días.",
            "Citrato de Magnesio 400 mg: 1 cápsula antes de dormir por 60 días."
          ]
        }
      ]
    },

    otra: {
      meds: [
        { name: "Acetaminofén 500 mg", freq: "1 comp c/8h si dolor o fiebre", days: "por 5 días" },
        { name: "Ibuprofeno 400 mg", freq: "1 comp c/8h con comidas", days: "por 5 días" },
        { name: "Omeprazol 20 mg", freq: "1 cáp en ayunas", days: "por 14 días" },
        { name: "Loratadina 10 mg", freq: "1 comp c/24h", days: "por 7 días" }
      ],
      packs: []
    }
  };

  // ==================== 1. APLICAR VADEMÉCUM A SPECIALTY ENGINE ====================
  function hydrateVademecumIntoEngine() {
    const engine = window.MedDeskApp.SpecialtyEngine;
    if (!engine || !engine.PROFILES) return;
    Object.entries(VADEMECUM_BY_SPECIALTY).forEach(([specKey, data]) => {
      if (!engine.PROFILES[specKey]) return;
      if (Array.isArray(data.meds) && data.meds.length) {
        engine.PROFILES[specKey].meds = data.meds;
      }
      if (Array.isArray(data.packs)) {
        engine.PROFILES[specKey].packs = data.packs;
      }
    });
  }

  // ==================== 2. BUSCADOR INSTANTÁNEO DENTRO DEL PANEL DE RECETA ====================
  function attachRxSearchFilter() {
    const panel = document.getElementById("sp-rx-specialty-panel");
    if (!panel || document.getElementById("sp-rx-filter-input")) return;

    const chipList = panel.querySelector(".sp-chip-list");
    if (!chipList) return;

    const inp = document.createElement("input");
    inp.type = "text";
    inp.id = "sp-rx-filter-input";
    inp.placeholder = "🔍 Filtrar medicamento habitual de tu especialidad...";
    inp.style.cssText = "padding:0.34rem 0.6rem; font-size:0.75rem; margin-bottom:0.45rem; background:#ffffff;";
    inp.addEventListener("input", () => {
      const q = inp.value.trim().toLowerCase();
      chipList.querySelectorAll(".sp-med-chip").forEach((btn) => {
        const match = !q || btn.textContent.toLowerCase().includes(q) || (btn.title || "").toLowerCase().includes(q);
        btn.style.display = match ? "" : "none";
      });
    });

    panel.insertBefore(inp, chipList);
  }

  function observeRxPanel() {
    const rxBox = document.getElementById("rx-builder-box");
    if (!rxBox || rxBox.dataset.vadObserved) return;
    rxBox.dataset.vadObserved = "1";
    const obs = new MutationObserver(() => attachRxSearchFilter());
    obs.observe(rxBox, { childList: true, subtree: true });
    attachRxSearchFilter();
  }

  // ==================== 3. SINCRONIZAR AL ARRANCAR ====================
  hydrateVademecumIntoEngine();

  API.onAppLaunch(function (ws) {
    hydrateVademecumIntoEngine();
    if (window.MedDeskApp.SpecialtyEngine && typeof window.MedDeskApp.SpecialtyEngine.refreshSpecialtyWidgets === "function") {
      window.MedDeskApp.SpecialtyEngine.refreshSpecialtyWidgets(ws);
    }
    observeRxPanel();
  });

  window.MedDeskApp.VademecumEspecialidades = VADEMECUM_BY_SPECIALTY;
})();
