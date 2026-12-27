// ============================================================================
// MÓDULO 10 — mod_especialidad_onboarding.js (V1 — Fase 1)
// Motor de Especialidades Médicas (19 áreas) + Asistente de Bienvenida (Onboarding):
// - Expande CONFIG.SPECIALTIES a 19 perfiles clínicos completos (Medicina General,
//   Interna, Pediatría, Ginecología, Cardiología, Traumatología/Columna, Cirugía,
//   Dermatología, Oftalmología, ORL, Urología, Gastroenterología, Endocrinología,
//   Neumología, Neurología, Psiquiatría/Psicología, Fisiatría, Nutrición y Otra).
// - Asistente de Bienvenida en 3 pasos para médicos nuevos al iniciar con Google
//   (y botón rápido en Dashboard / Perfil para cambiar o probar cualquier área).
// - Elimina el sesgo de columna para otras especialidades: adapta automáticamente
//   atajos de Examen Físico, Rayos X, RMN, TAC, Laboratorios, Medicamentos y
//   Certificados según el área médica del usuario.
// - Panel de Medicamentos y Packs de Consulta de tu Especialidad en 1 clic dentro
//   de Indicación de Medicamentos (+ Calculadora Pediátrica mg/kg/mL en Pediatría)
//   y chips rápidos de CIE-10 frecuentes en Historia Clínica y Documentos.
// - Instala plantillas recomendadas propias de la especialidad y oculta las que
//   no corresponden al área (siempre reversible por el médico).
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API || !window.MedDeskApp.CONFIG) return;

  const { API, CONFIG, Drive, Storage, Templates } = window.MedDeskApp;

  // ==================== 1. CATÁLOGO COMPLETO DE 19 ESPECIALIDADES ====================
  const SPECIALTY_PROFILES = {
    general: {
      label: "Medicina General / Familiar",
      shortName: "Medicina General",
      icon: "🩺",
      line1: "MEDICINA GENERAL",
      line2: "ATENCIÓN MÉDICA INTEGRAL",
      examSnippets: [
        { label: "Estado general", text: "Paciente consciente, orientado en tiempo, espacio y persona, afebril, normohidratado, eupneico, en buenas condiciones generales." },
        { label: "Cardiopulmonar", text: "Tórax simétrico, expansibilidad conservada, murmullo vesicular audible en ambos campos pulmonares sin agregados. Ruidos cardíacos rítmicos, normofonéticos, sin soplos." },
        { label: "Abdomen", text: "Abdomen blando, depresible, no doloroso a la palpación superficial ni profunda, sin visceromegalias, ruidos hidroaéreos presentes." },
        { label: "ORL / Garganta", text: "Orofaringe sin exudados ni hipertrofia amigdalina, membranas timpánicas íntegras, sin adenopatías cervicales palpables." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Tórax PA", text: "- Radiografía de tórax posteroanterior (PA) y lateral." },
          { label: "Rx Senos Paranasales", text: "- Radiografía de senos paranasales (Waters / Caldwell)." },
          { label: "Rx Abdomen Simple", text: "- Radiografía simple de abdomen de pie y decúbito." }
        ],
        resonancia: [
          { label: "RMN Cerebral", text: "- Resonancia Magnética cerebral simple." },
          { label: "RMN Rodilla / Hombro", text: "- Resonancia Magnética articular para evaluación de partes blandas." }
        ],
        tomografia: [
          { label: "TAC Tórax", text: "- Tomografía Computarizada de tórax simple." },
          { label: "TAC Abdominopélvica", text: "- Tomografía Computarizada abdominopélvica." },
          { label: "TAC Cráneo", text: "- Tomografía Computarizada de cráneo simple." }
        ],
        densitometria: [
          { label: "Tamizaje DMO", text: "Evaluación de densidad mineral ósea (columna lumbar y cadera) para tamizaje de osteopenia / osteoporosis." }
        ],
        medicamentos: [
          { label: "Medidas generales", text: "Recomendaciones: Hidratación oral abundante, reposo relativo y acudir a control o emergencias ante signos de alarma (fiebre persistente, dificultad respiratoria o empeoramiento)." }
        ],
        laboratorio: [
          { label: "Chequeo General", text: "- Hemograma completo\n- Glicemia en ayunas y HbA1c\n- Perfil lipídico completo (Colesterol total, HDL, LDL, Triglicéridos)\n- Urea, Creatinina y Ácido Úrico\n- Transaminasas (TGO/AST, TGP/ALT)\n- TSH\n- Examen general de orina" },
          { label: "Perfil Infeccioso / Fiebre", text: "- Hemograma completo con plaquetas\n- Proteína C Reactiva (PCR)\n- Examen general de orina\n- Antígeno NS1 / Dengue IgM-IgG (según días de fiebre)" }
        ]
      },
      meds: [
        { name: "Acetaminofén (Paracetamol) 500 mg", freq: "1 comp c/8h", days: "por 5 días" },
        { name: "Ibuprofeno 400 mg", freq: "1 comp c/8h con comidas", days: "por 5 días" },
        { name: "Amoxicilina + Ác. Clavulánico 875/125 mg", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Azitromicina 500 mg", freq: "1 comp cada 24h", days: "por 3 días" },
        { name: "Loratadina 10 mg", freq: "1 comp al día", days: "por 7 días" },
        { name: "Omeprazol 20 mg", freq: "1 cápsula en ayunas", days: "por 14 días" },
        { name: "Losartán 50 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Metformina 850 mg", freq: "1 comp con cena", days: "uso continuo" }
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
          label: "Gastritis / Dispepsia",
          items: [
            "Omeprazol 20 mg: 1 cápsula 30 minutos antes del desayuno por 14 días.",
            "Sucralfato 1 g: 1 sobre o 10 mL 1 hora antes de las comidas principales por 7 días.",
            "Dieta blanda baja en grasas, picantes, café y cítricos."
          ]
        },
        {
          label: "Infección Urinaria No Complicada",
          items: [
            "Nitrofurantoína 100 mg: 1 cápsula cada 12 horas con alimentos por 5 días.",
            "Fenazopiridina 200 mg: 1 comprimido cada 8 horas por 2 días (puede teñir la orina de naranja).",
            "Aumentar ingesta de agua (2–2.5 L/día) y repetir examen de orina al finalizar."
          ]
        }
      ],
      cie10: [
        { code: "J06.9", desc: "Infección aguda de las vías respiratorias superiores" },
        { code: "I10", desc: "Hipertensión esencial (primaria)" },
        { code: "E11.9", desc: "Diabetes mellitus tipo 2 sin complicaciones" },
        { code: "N39.0", desc: "Infección de vías urinarias, sitio no especificado" },
        { code: "K29.7", desc: "Gastritis, no especificada" },
        { code: "A09", desc: "Gastroenteritis y colitis de origen infeccioso" },
        { code: "R51", desc: "Cefalea" }
      ],
      hiddenBuiltins: ["densitometria"],
      customTemplates: [
        {
          id: "sp_gen_eco",
          shortLabel: "Ecografía",
          icon: "📡",
          pillTitle: "INDICACIÓN DE ECOGRAFÍA / SONOGRAFÍA",
          secondField: "diagnosis",
          sectionHeading: "Estudio ecográfico solicitado:",
          checksLabel: "Modalidad:",
          checksOptions: ["Convencional", "Doppler Color", "En ayunas"],
          defaultText: "Se solicita estudio ecográfico para evaluación clínica de {{paciente}}:\n- Región / órgano: \n- Observaciones: ",
          snippetsText: "Abdominal completa | - Sonografía abdominal completa (hígado, vesícula, páncreas, bazo y riñones).\nRenal y vesical | - Sonografía renal y de vías urinarias (con medición de residuo postmiccional).\nTiroidea | - Ecografía tiroidea y cervical.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    interna: {
      label: "Medicina Interna",
      shortName: "Medicina Interna",
      icon: "🫀",
      line1: "MEDICINA INTERNA",
      line2: "EVALUACIÓN CLÍNICA Y PREOPERATORIA",
      examSnippets: [
        { label: "General estable", text: "Paciente consciente, orientado, hemodinámicamente estable, afebril, normohidratado, eupneico, sin signos de dificultad respiratoria." },
        { label: "Cardiopulmonar", text: "Cuello sin ingurgitación yugular. Campos pulmonares bien ventilados sin estertores ni sibilancias. Ruidos cardíacos rítmicos, normofonéticos, sin soplos ni tercer ruido." },
        { label: "Abdomen y MMII", text: "Abdomen blando, depresible, indoloro, sin visceromegalias. Miembros inferiores simétricos, pulsos pedios presentes, sin edema ni signos de TVP." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Tórax PA/Lat", text: "- Radiografía de tórax PA y lateral (evaluación de silueta cardiomediastínica y parénquima pulmonar)." }
        ],
        resonancia: [
          { label: "RMN Cerebral", text: "- Resonancia Magnética cerebral simple y con contraste." },
          { label: "RMN Abdominal", text: "- Resonancia Magnética de abdomen superior / colangiorresonancia." }
        ],
        tomografia: [
          { label: "TAC Tórax Alta Res.", text: "- Tomografía Computarizada de tórax de alta resolución (TACAR)." },
          { label: "AngioTAC Pulmonar", text: "- Angio-Tomografía Computarizada de tórax protocolo TEP." },
          { label: "TAC Abdomen c/c", text: "- Tomografía Computarizada abdominopélvica con doble contraste." }
        ],
        densitometria: [
          { label: "DMO Tamizaje", text: "Densitometría ósea de columna lumbar y cuello femoral para evaluación de masa ósea." }
        ],
        medicamentos: [
          { label: "Control crónico", text: "Recomendaciones: Llevar registro diario de presión arterial y/o glucemia capilar, dieta hiposódica/balanceada y acudir a control con resultados." }
        ],
        laboratorio: [
          { label: "Metabólico / Renal", text: "- Hemograma completo\n- Glicemia basal y Hemoglobina Glicosilada (HbA1c)\n- Creatinina, Urea, Electrolitos (Na, K, Cl)\n- Relación Albúmina/Creatinina en orina\n- Perfil lipídico completo\n- Perfil hepático (AST, ALT, FA, Bilirrubinas)\n- TSH y T4 libre" },
          { label: "Riesgo Preoperatorio", text: "- Hemograma completo\n- TP, TPT, INR\n- Glicemia, Urea, Creatinina, Na, K\n- Tipificación sanguínea\n- Examen general de orina\n- Electrocardiograma de 12 derivaciones" }
        ]
      },
      meds: [
        { name: "Losartán 50 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Amlodipino 5 mg", freq: "1 comp c/24h", days: "uso continuo" },
        { name: "Atorvastatina 20 mg", freq: "1 comp en la noche", days: "uso continuo" },
        { name: "Metformina 850 mg", freq: "1 comp c/12h con comidas", days: "uso continuo" },
        { name: "Empagliflozina 10 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Ácido Acetilsalicílico 81 mg", freq: "1 comp al mediodía", days: "uso continuo" },
        { name: "Levotiroxina 50 mcg", freq: "1 comp en ayunas estrictas", days: "uso continuo" }
      ],
      packs: [
        {
          label: "Control HTA + Dislipidemia",
          items: [
            "Losartán 50 mg: 1 comprimido cada 24 horas en la mañana.",
            "Atorvastatina 20 mg: 1 comprimido cada noche.",
            "Dieta hiposódica (< 2 g sodio/día), caminata 30 min/día y registro semanal de presión arterial."
          ]
        },
        {
          label: "Control Diabetes Tipo 2",
          items: [
            "Metformina 850 mg: 1 comprimido con desayuno y cena.",
            "Control de glucemia capilar en ayunas y 2 horas postprandial.",
            "Plan nutricional bajo en carbohidratos simples y control con HbA1c en 3 meses."
          ]
        }
      ],
      cie10: [
        { code: "I10", desc: "Hipertensión esencial (primaria)" },
        { code: "E11.9", desc: "Diabetes mellitus tipo 2" },
        { code: "E78.5", desc: "Hiperlipidemia / Dislipidemia" },
        { code: "E03.9", desc: "Hipotiroidismo, no especificado" },
        { code: "N18.9", desc: "Enfermedad renal crónica" },
        { code: "D50.9", desc: "Anemia por deficiencia de hierro" }
      ],
      hiddenBuiltins: [],
      customTemplates: [
        {
          id: "sp_int_preop",
          shortLabel: "Riesgo Preop.",
          icon: "📋",
          pillTitle: "EVALUACIÓN MÉDICA PREOPERATORIA",
          secondField: "cedula",
          sectionHeading: "Resumen de evaluación preoperatoria:",
          checksLabel: "Riesgo ASA:",
          checksOptions: ["ASA I", "ASA II", "ASA III"],
          defaultText: "Paciente: {{paciente}} ({{edad}})\nProcedimiento programado: \nAntecedentes relevantes: \nElectrocardiograma / Laboratorios: \n\nConclusión y recomendaciones perioperatorias:\n- Paciente apto(a) / con riesgo quirúrgico _______ para el procedimiento propuesto.\n- Mantener medicación antihipertensiva habitual el día de la cirugía con un sorbo de agua.",
          snippetsText: "Suspender anticoagulante | - Coordinar suspensión de anticoagulante / antiagregante según protocolo quirúrgico.\nAyuno 8 horas | - Cumplir ayuno estricto de 8 horas previo al procedimiento.",
          supportsHistoryImport: true,
          isStructured: true
        }
      ]
    },

    pediatria: {
      label: "Pediatría y Puericultura",
      shortName: "Pediatría",
      icon: "👶",
      line1: "PEDIATRÍA Y PUERICULTURA",
      line2: "ATENCIÓN INTEGRAL INFANTIL",
      hasPediatricCalc: true,
      examSnippets: [
        { label: "General pediátrico", text: "Paciente activo, reactivo, alerta, hidratado, afebril, buena coloración mucocutánea, llenado capilar < 2 segundos." },
        { label: "ORL / Faringe", text: "Orofaringe húmeda sin exudados, amígdalas eutróficas, membranas timpánicas perladas con reflejo luminoso presente." },
        { label: "Respiratorio", text: "Tórax simétrico sin tirajes ni aleteo nasal, murmullo vesicular audible bilateral sin sibilancias ni crepitantes." },
        { label: "Abdomen / Piel", text: "Abdomen blando, depresible, no doloroso, ruidos hidroaéreos presentes. Piel íntegra sin exantemas." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Tórax Pediátrico", text: "- Radiografía de tórax AP (evaluación de infiltrados o hiperinsuflación)." },
          { label: "Edad Ósea (Mano Izq)", text: "- Radiografía de mano y muñeca izquierda AP para determinación de edad ósea." },
          { label: "Rx Cavum / Adenoides", text: "- Radiografía lateral de cavum faríngeo." }
        ],
        resonancia: [
          { label: "RMN Cerebral Pediátrica", text: "- Resonancia Magnética cerebral (valorar requerimiento de sedación según edad)." }
        ],
        tomografia: [
          { label: "TAC Cráneo Simple", text: "- Tomografía Computarizada de cráneo simple." }
        ],
        medicamentos: [
          { label: "Signos de alarma pediátricos", text: "Signos de alarma (acudir de inmediato a emergencias): fiebre que no cede, hundimiento de costillas o respiración rápida, rechazo total de líquidos, somnolencia excesiva o vómitos persistentes." }
        ],
        laboratorio: [
          { label: "Control Pediátrico", text: "- Hemograma completo\n- Examen general de orina\n- Coprológico seriado\n- Ferritina y hierro sérico (si sospecha anemia)" },
          { label: "Perfil Fiebre / Infección", text: "- Hemograma completo\n- Proteína C Reactiva (PCR)\n- Examen general de orina y urocultivo\n- Panel viral respiratorio / Dengue según clínica" }
        ],
        certificado: [
          { label: "Constancia Escolar / Sano", text: "Por medio de la presente certifico que el/la menor arriba indicado(a) fue evaluado(a) en nuestra consulta de Pediatría, encontrándose en buenas condiciones generales de salud, apto(a) para reintegrarse a sus actividades escolares y deportivas.\n\nSe expide a solicitud de los padres para los fines correspondientes." }
        ]
      },
      meds: [
        { name: "Acetaminofén susp. 120 mg/5 mL", freq: "___ mL c/6h si fiebre", days: "por 3–5 días" },
        { name: "Ibuprofeno susp. 100 mg/5 mL", freq: "___ mL c/8h con alimentos", days: "por 3–5 días" },
        { name: "Amoxicilina susp. 250 mg/5 mL", freq: "___ mL c/8h", days: "por 7–10 días" },
        { name: "Amoxicilina/Clavulánico 400/57 mg/5 mL", freq: "___ mL c/12h", days: "por 7 días" },
        { name: "Cetirizina jarabe 5 mg/5 mL", freq: "___ mL c/24h", days: "por 7 días" },
        { name: "Sales de Rehidratación Oral (SRO)", freq: "Ofrecer a tolerancia tras cada evacuación", days: "mientras dure diarrea" },
        { name: "Probiótico pediátrico (S. boulardii / L. rhamnosus)", freq: "1 sobre o 5 gotas al día", days: "por 5–7 días" },
        { name: "Salbutamol aerosol 100 mcg (con espaciador)", freq: "2 puff c/6–8h", days: "por 5 días" }
      ],
      packs: [
        {
          label: "Infección Respiratoria Alta",
          items: [
            "Lavados nasales con solución salina fisiológica antes de dormir y de alimentarse.",
            "Acetaminofén suspensión: ___ mL cada 6 horas solo si fiebre > 38°C o malestar.",
            "Abundantes líquidos, ambiente ventilado y vigilancia de signos de alarma respiratoria."
          ]
        },
        {
          label: "Gastroenteritis Aguda (EDA)",
          items: [
            "Sales de Rehidratación Oral (SRO): ofrecer en sorbos pequeños frecuentes tras cada vómito o diarrea.",
            "Probiótico pediátrico: 1 sobre disuelto en agua cada 24 horas por 5 días.",
            "Sulfato de Zinc jarabe: dosis según edad por 10 días. Mantener lactancia/alimentación habitual sin jugos azucarados."
          ]
        }
      ],
      cie10: [
        { code: "Z00.1", desc: "Control de salud de rutina del niño" },
        { code: "J06.9", desc: "Infección aguda de vías respiratorias superiores" },
        { code: "J03.9", desc: "Amigdalitis aguda" },
        { code: "H66.9", desc: "Otitis media aguda" },
        { code: "A09", desc: "Gastroenteritis aguda infecciosa" },
        { code: "J45.9", desc: "Asma / Sibilancia recurrente" },
        { code: "L20.9", desc: "Dermatitis atópica" }
      ],
      hiddenBuiltins: ["densitometria", "tomografia"],
      customTemplates: [
        {
          id: "sp_ped_ninosano",
          shortLabel: "Niño Sano",
          icon: "🧸",
          pillTitle: "CONTROL DE NIÑO SANO Y CRECIMIENTO",
          secondField: "diagnosis",
          sectionHeading: "Evaluación pediátrica integral:",
          checksLabel: "Esquema vacunal:",
          checksOptions: ["Al día", "Pendiente dosis", "Se indica vacuna"],
          defaultText: "Paciente: {{paciente}} | Edad: {{edad}}\nPeso: ____ kg | Talla: ____ cm | Perímetro cefálico: ____ cm\nDesarrollo psicomotor: Acorde a edad.\nAlimentación: \n\nIndicaciones y pautas de puericultura:\n- Próximo control pediátrico en: ",
          snippetsText: "Lactancia exclusiva | - Continuar lactancia materna exclusiva a libre demanda.\nAlimentación complementaria | - Iniciar alimentación complementaria saludable, sin sal ni azúcar añadida.",
          supportsHistoryImport: false,
          isStructured: true
        }
      ]
    },

    ginecologia: {
      label: "Ginecología y Obstetricia",
      shortName: "Gineco-Obstetricia",
      icon: "🤰",
      line1: "GINECOLOGÍA Y OBSTETRICIA",
      line2: "SALUD INTEGRAL DE LA MUJER",
      examSnippets: [
        { label: "General y mamas", text: "Paciente consciente, orientada, normotensa, afebril. Mamas simétricas sin nódulos palpables ni secreción por pezón, axilas libres." },
        { label: "Control prenatal", text: "Abdomen grávido acorde a edad gestacional. Altura uterina: ___ cm. Frecuencia cardíaca fetal (FCF): ___ lpm presente y rítmica. Movimientos fetales presentes. Sin edema en miembros inferiores." },
        { label: "Especuloscopía", text: "Genitales externos normoconfigurados. Especuloscopía: vagina normotérmica, cérvix de aspecto sano sin lesiones macroscópicas ni sangrado activo." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Mamografía Bilateral", text: "- Mamografía digital bilateral con proyecciones cráneo-caudal y medio-lateral oblicua." }
        ],
        resonancia: [
          { label: "RMN Pélvica", text: "- Resonancia Magnética pélvica con protocolo ginecológico (útero, anexos y endometriosis)." },
          { label: "RMN Mamaria", text: "- Resonancia Magnética de mamas con contraste." }
        ],
        tomografia: [
          { label: "TAC Abdominopélvica", text: "- Tomografía Computarizada abdominopélvica con contraste." }
        ],
        densitometria: [
          { label: "DMO Menopausia", text: "Densitometría mineral ósea de columna lumbar y cadera (control climatérico / menopausia)." }
        ],
        medicamentos: [
          { label: "Signos alarma embarazo", text: "Signos de alarma obstétrica (acudir de inmediato a emergencias): sangrado vaginal, pérdida de líquido, contracciones regulares dolorosas, cefalea intensa, visión borrosa o disminución de movimientos fetales." }
        ],
        laboratorio: [
          { label: "Perfil Prenatal 1er Trim.", text: "- Hemograma completo\n- Tipificación sanguínea (Grupo y Rh) + Coombs indirecto si Rh negativo\n- Glicemia en ayunas\n- VDRL, VIH, HBsAg, Anti-VHC\n- Toxoplasma IgG/IgM, Rubéola IgG, CMV IgG/IgM\n- TSH\n- Examen general de orina y urocultivo" },
          { label: "Perfil Hormonal Ginecológico", text: "- FSH, LH, Estradiol (día 3 del ciclo)\n- Prolactina basal\n- TSH y T4 libre\n- Testosterona total y libre, DHEA-S\n- Insulina basal y glicemia" }
        ]
      },
      meds: [
        { name: "Ácido Fólico 5 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Multivitamínico Prenatal con DHA + Hierro", freq: "1 cápsula al día con comida", days: "durante el embarazo" },
        { name: "Progesterona micronizada 200 mg", freq: "1 cápsula vaginal en la noche", days: "por 14 días" },
        { name: "Clotrimazol óvulos 500 mg (o 100 mg)", freq: "1 óvulo intravaginal en la noche", days: "dosis única / 6 noches" },
        { name: "Metronidazol + Nistatina óvulos", freq: "1 óvulo intravaginal en la noche", days: "por 7–10 noches" },
        { name: "Ácido Mefenámico 500 mg", freq: "1 comp c/8h durante menstruación", days: "por 3 días" }
      ],
      packs: [
        {
          label: "Suplementación Prenatal",
          items: [
            "Ácido Fólico 5 mg: 1 comprimido al día.",
            "Multivitamínico Prenatal con Hierro y DHA: 1 cápsula diaria después del almuerzo.",
            "Acudir a control prenatal mensual con resultados de laboratorios y ecografía."
          ]
        },
        {
          label: "Vulvovaginitis / Flujo",
          items: [
            "Tratamiento intravaginal nocturno según agente etiológico por 7 noches.",
            "Higiene íntima con jabón neutro suave, ropa interior de algodón y evitar duchas vaginales."
          ]
        }
      ],
      cie10: [
        { code: "Z34.9", desc: "Supervisión de embarazo normal" },
        { code: "Z01.4", desc: "Examen ginecológico de rutina (Papanicolaou)" },
        { code: "N76.0", desc: "Vaginitis aguda" },
        { code: "E28.2", desc: "Síndrome de ovario poliquístico (SOP)" },
        { code: "D25.9", desc: "Leiomioma del útero (Miomatosis uterina)" },
        { code: "N92.0", desc: "Menstruación excesiva y frecuente" },
        { code: "N95.1", desc: "Estados menopáusicos y climatéricos" }
      ],
      hiddenBuiltins: ["tomografia"],
      customTemplates: [
        {
          id: "sp_gin_eco",
          shortLabel: "Eco Gineco/Obst.",
          icon: "📡",
          pillTitle: "INDICACIÓN DE ECOGRAFÍA GINECOLÓGICA / OBSTÉTRICA",
          secondField: "diagnosis",
          sectionHeading: "Estudio sonográfico solicitado:",
          checksLabel: "Tipo:",
          checksOptions: ["Transvaginal", "Pélvica", "Obstétrica", "Doppler / Morfológica"],
          defaultText: "Paciente: {{paciente}} | Edad: {{edad}}\nFUM: ___/___/_____ | Semanas estimadas: _____\n\nSe solicita sonografía para valoración de:",
          snippetsText: "Eco Obstétrica | - Ecografía obstétrica con biometría fetal, vitalidad, placenta y líquido amniótico.\nEco Transvaginal | - Ecografía pélvica transvaginal (útero, endometrio y anexos).\nSonografía Mamaria | - Sonografía mamaria bilateral y regiones axilares.",
          supportsHistoryImport: false,
          isStructured: false
        },
        {
          id: "sp_gin_pap",
          shortLabel: "PAP / Colposcopía",
          icon: "🔬",
          pillTitle: "SOLICITUD DE CITOLOGÍA CERVICAL (PAP) / COLPOSCOPÍA",
          secondField: "diagnosis",
          sectionHeading: "Estudios cervicales solicitados:",
          checksLabel: "Estudio:",
          checksOptions: ["Citología convencional", "Base líquida", "Tipificación VPH", "Colposcopía"],
          defaultText: "Indicaciones previas para la toma:\n- No estar en período menstrual.\n- Abstinencia sexual y no aplicar óvulos, cremas ni duchas vaginales 48 horas antes.",
          snippetsText: "Co-test VPH | - Citología cervical en base líquida + prueba molecular de VPH de alto riesgo.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    cardiologia: {
      label: "Cardiología",
      shortName: "Cardiología",
      icon: "❤️",
      line1: "CARDIOLOGÍA CLÍNICA",
      line2: "EVALUACIÓN CARDIOVASCULAR",
      examSnippets: [
        { label: "Cardiovascular normal", text: "Cuello sin ingurgitación yugular, pulsos carotídeos simétricos sin soplos. Ruidos cardíacos rítmicos, normofonéticos, sin soplos, galope ni frote. Pulsos periféricos presentes y simétricos, sin edema maleolar." },
        { label: "Pulmonar", text: "Campos pulmonares bien ventilados, sin crepitantes bibasales ni signos de congestión pulmonar." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Tórax PA", text: "- Radiografía de tórax PA para valoración de índice cardiotorácico y congestión vascular pulmonar." }
        ],
        resonancia: [
          { label: "Cardio-RMN", text: "- Resonancia Magnética Cardíaca con gadolinio para evaluación de viabilidad / fibrosis miocárdica." }
        ],
        tomografia: [
          { label: "AngioTAC Coronaria", text: "- Angiotomografía Coronaria y Score de Calcio coronario." }
        ],
        medicamentos: [
          { label: "Medidas cardiovasculares", text: "Recomendaciones: Dieta cardiosaludable baja en sodio y grasas saturadas, registro diario de presión arterial y frecuencia cardíaca, actividad física aeróbica progresiva según tolerancia." }
        ],
        laboratorio: [
          { label: "Perfil Cardiometabólico", text: "- Hemograma completo\n- Perfil lipídico (Colesterol total, HDL, LDL, Triglicéridos, ApoB)\n- Glicemia en ayunas y HbA1c\n- Urea, Creatinina, Electrolitos (Na, K, Mg)\n- TSH\n- Ácido Úrico y PCR ultrasensible" },
          { label: "Insuficiencia Cardíaca", text: "- NT-proBNP / BNP\n- Creatinina, Urea, Na, K\n- Hemograma y perfil férrico (Ferritina, % saturación transferrina)" }
        ]
      },
      meds: [
        { name: "Bisoprolol 5 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Valsartán 160 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Amlodipino 5 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Rosuvastatina 20 mg", freq: "1 comp en la noche", days: "uso continuo" },
        { name: "Aspirina 81 mg", freq: "1 comp al mediodía", days: "uso continuo" },
        { name: "Clopidogrel 75 mg", freq: "1 comp al día", days: "uso continuo" },
        { name: "Apixabán 5 mg", freq: "1 comp c/12h", days: "uso continuo" },
        { name: "Furosemida 40 mg", freq: "1 comp en la mañana", days: "según control" }
      ],
      packs: [
        {
          label: "Prevención Cardiovascular",
          items: [
            "Rosuvastatina 20 mg: 1 comprimido cada noche.",
            "Antihipertensivo habitual según esquema indicado.",
            "Registro de presión arterial mañana/noche y caminata 30–40 minutos 5 días/semana."
          ]
        }
      ],
      cie10: [
        { code: "I10", desc: "Hipertensión arterial esencial" },
        { code: "I48.9", desc: "Fibrilación y aleteo auricular" },
        { code: "I25.1", desc: "Enfermedad isquémica crónica del corazón" },
        { code: "I50.9", desc: "Insuficiencia cardíaca" },
        { code: "E78.5", desc: "Dislipidemia" },
        { code: "R00.2", desc: "Palpitaciones" },
        { code: "R07.4", desc: "Dolor en el pecho, no especificado" }
      ],
      hiddenBuiltins: ["densitometria"],
      customTemplates: [
        {
          id: "sp_car_estudios",
          shortLabel: "Estudios Cardio",
          icon: "📈",
          pillTitle: "INDICACIÓN DE ESTUDIOS CARDIOVASCULARES",
          secondField: "diagnosis",
          sectionHeading: "Estudios diagnósticos solicitados:",
          checksLabel: "Modalidad:",
          checksOptions: ["EKG 12 derivaciones", "Ecocardiograma TT", "Holter 24h", "MAPA 24h", "Prueba de Esfuerzo"],
          defaultText: "Paciente: {{paciente}} ({{edad}})\nDiagnóstico / Motivo: {{diagnostico}}\n\nDetalle de estudios solicitados:\n- ",
          snippetsText: "Ecocardiograma Doppler | - Ecocardiograma transtorácico Doppler color con evaluación de FEVI y válvulas.\nMAPA 24h | - Monitoreo Ambulatorio de Presión Arterial (MAPA) de 24 horas.\nHolter 24h | - Monitoreo Holter electrocardiográfico de 24 horas.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    traumatologia: {
      label: "Traumatología, Ortopedia y Cirugía de Columna",
      shortName: "Traumatología / Columna",
      icon: "🦴",
      line1: "TRAUMATOLOGÍA Y ORTOPEDIA",
      line2: "CIRUGÍA DE COLUMNA",
      examSnippets: [
        { label: "Estado general", text: "Paciente orientado, afebril, eupneico, tolerando oxígeno ambiente." },
        { label: "Columna lumbar", text: "Columna lumbar: alineación conservada, dolor a la palpación paravertebral, Lasègue negativo bilateral, fuerza muscular 5/5 en miotomas L2-S1, sensibilidad conservada, ROT normorreflécticos." },
        { label: "Columna cervical", text: "Columna cervical: arcos de movilidad conservados, Spurling negativo, fuerza muscular 5/5 en miotomas C5-T1, sin signos de mielopatía (Hoffmann negativo)." },
        { label: "Postoperatorio", text: "Herida quirúrgica limpia, seca, bordes afrontados sin signos de infección ni dehiscencia. Estado neurovascular distal íntegro." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Col. Lumbar AP/Lat", text: "- Radiografía de columna lumbosacra AP y Lateral en bipedestación." },
          { label: "Lumbar Dinámicas", text: "- Radiografía de columna lumbar dinámicas (flexión y extensión máxima)." },
          { label: "Espinograma Total", text: "- Espinograma / Radiografía panorámica de columna vertebral completa AP y Lateral en bipedestación (con inclusión de cabezas femorales)." },
          { label: "Col. Cervical AP/Lat", text: "- Radiografía de columna cervical AP, Lateral y Oblicuas." },
          { label: "Pelvis / Rodilla AP", text: "- Radiografía de pelvis AP centrada en sínfisis púbica / Rodillas AP con carga y lateral." }
        ],
        resonancia: [
          { label: "RMN Col. Lumbar", text: "- Resonancia Magnética de columna lumbosacra (evaluación de discos intervertebrales, canal medular y raíces nerviosas)." },
          { label: "RMN Col. Cervical", text: "- Resonancia Magnética de columna cervical (evaluación de canal medular y forámenes neurales)." },
          { label: "RMN Col. Dorsal", text: "- Resonancia Magnética de columna torácica / dorsal." },
          { label: "RMN Col. Total", text: "- Resonancia Magnética de columna vertebral completa (cervical, torácica y lumbar)." },
          { label: "RMN Rodilla / Hombro", text: "- Resonancia Magnética articular de rodilla / hombro simple." }
        ],
        tomografia: [
          { label: "TAC Lumbar 3D", text: "- Tomografía Computarizada de columna lumbosacra con cortes finos y reconstrucción multiplanar / 3D para evaluación ósea y planificación quirúrgica." },
          { label: "TAC Cervical", text: "- Tomografía Computarizada de columna cervical con reconstrucción 3D." },
          { label: "TAC Toracolumbar", text: "- Tomografía Computarizada de columna toracolumbar con reconstrucción sagital, coronal y 3D." }
        ],
        densitometria: [
          { label: "Evaluación DMO", text: "Evaluación de densidad mineral ósea (T-score / Z-score) para descarte de osteopenia / osteoporosis y valoración de calidad ósea." },
          { label: "Preoperatorio Columna", text: "Estudio de calidad ósea preoperatoria previo a instrumentación vertebral." }
        ],
        medicamentos: [
          { label: "Medidas higiene columna", text: "Recomendaciones: Evitar levantar objetos pesados, mantener higiene postural y acudir a control con resultados." }
        ],
        laboratorio: [
          { label: "Perfil Preoperatorio", text: "- Hemograma completo\n- Tiempos de coagulación (TP, TPT, INR)\n- Glicemia en ayunas, Urea, Creatinina\n- Electrolitos séricos (Na, K, Cl)\n- Tipificación sanguínea (Grupo y Rh)\n- Serología (VIH, HBsAg, Anti-VHC, VDRL)\n- Examen general de orina" },
          { label: "Perfil Metabólico Óseo", text: "- Calcio sérico y calcio iónico\n- Fósforo sérico\n- Vitamina D (25-OH)\n- Paratohormona (PTH)\n- Fosfatasa alcalina" },
          { label: "Inflamatorio / Infeccioso", text: "- Hemograma completo\n- Velocidad de Sedimentación Globular (VSG)\n- Proteína C Reactiva (PCR cuantitativa)\n- Procalcitonina" }
        ]
      },
      meds: [
        { name: "Etoricoxib 90 mg", freq: "1 comp al día con comida", days: "por 7 días" },
        { name: "Celecoxib 200 mg", freq: "1 cáp c/12h", days: "por 7 días" },
        { name: "Pregabalina 75 mg", freq: "1 cáp en la noche", days: "por 15–30 días" },
        { name: "Tiocolchicósido 4 mg (o Ciclobenzaprina 10 mg)", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Tramadol + Paracetamol 37.5/325 mg", freq: "1 comp c/8h si dolor intenso", days: "por 5 días" },
        { name: "Complejo B (B1-B6-B12)", freq: "1 comp al día", days: "por 30 días" },
        { name: "Omeprazol 20 mg", freq: "1 cáp en ayunas", days: "mientras tome AINEs" },
        { name: "Vitamina D3 2000 UI + Calcio", freq: "1 comp al día", days: "por 60 días" }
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
          label: "Contractura Cervical / Lumbar",
          items: [
            "Celecoxib 200 mg: 1 cápsula cada 12 horas por 5 días.",
            "Ciclobenzaprina 10 mg: 1 comprimido cada noche por 7 días.",
            "Medidas de higiene postural y terapia física al ceder fase aguda."
          ]
        }
      ],
      cie10: [
        { code: "M54.5", desc: "Lumbago no especificado" },
        { code: "M51.1", desc: "Trastorno de disco lumbar con radiculopatía" },
        { code: "M41.9", desc: "Escoliosis" },
        { code: "M54.2", desc: "Cervicalgia" },
        { code: "M48.0", desc: "Estenosis espinal" },
        { code: "M17.9", desc: "Gonartrosis (Artrosis de rodilla)" },
        { code: "M75.1", desc: "Síndrome del manguito rotador" }
      ],
      hiddenBuiltins: [],
      customTemplates: []
    },

    cirugia: {
      label: "Cirugía General y Laparoscópica",
      shortName: "Cirugía General",
      icon: "🏥",
      line1: "CIRUGÍA GENERAL",
      line2: "CIRUGÍA LAPAROSCÓPICA",
      examSnippets: [
        { label: "Abdomen sin irritación", text: "Abdomen plano, blando, depresible, no doloroso a la palpación superficial ni profunda, sin masas, signos de Murphy y Blumberg negativos, ruidos hidroaéreos presentes." },
        { label: "Pared abdominal / Hernia", text: "Región inguinal / umbilical: defecto herniario reductible a la maniobra de Valsalva, sin signos de incarceración ni estrangulación." },
        { label: "Herida postoperatoria", text: "Herida quirúrgica limpia, seca, bordes bien afrontados, sin eritema, calor, edema ni secreción." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Tórax Preop.", text: "- Radiografía de tórax PA preoperatoria." },
          { label: "Rx Abdomen de pie", text: "- Radiografía simple de abdomen de pie y decúbito." }
        ],
        resonancia: [
          { label: "Colangiorresonancia", text: "- Colangiorresonancia magnética (evaluación de vía biliar y páncreas)." }
        ],
        tomografia: [
          { label: "TAC Abdomen c/c", text: "- Tomografía Computarizada abdominopélvica con contraste oral y endovenoso." }
        ],
        medicamentos: [
          { label: "Cuidados herida", text: "Cuidados de herida quirúrgica: Mantener limpia y seca, lavado suave con agua y jabón neutro, evitar levantar peso > 5 kg por 4 semanas y acudir si fiebre o secreción." }
        ],
        laboratorio: [
          { label: "Perfil Preoperatorio", text: "- Hemograma completo\n- TP, TPT, INR\n- Glicemia, Urea, Creatinina\n- Perfil hepático (AST, ALT, FA, Bilirrubinas, GGT)\n- Tipificación sanguínea (Grupo y Rh)\n- Serología (VIH, HBsAg, Anti-VHC, VDRL)\n- Examen general de orina" }
        ]
      },
      meds: [
        { name: "Ketorolaco 10 mg", freq: "1 comp c/8h", days: "por 4 días" },
        { name: "Dexketoprofeno 25 mg", freq: "1 comp c/8h con comida", days: "por 5 días" },
        { name: "Cefadroxilo 500 mg", freq: "1 cáp c/12h", days: "por 7 días" },
        { name: "Amoxicilina/Clavulánico 875/125 mg", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Esomeprazol 40 mg", freq: "1 comp en ayunas", days: "por 14 días" },
        { name: "Polietilenglicol 3350 (17 g)", freq: "1 sobre disuelto en agua al día", days: "por 7 días" }
      ],
      packs: [
        {
          label: "Alta Postoperatoria General",
          items: [
            "Dexketoprofeno 25 mg: 1 comprimido cada 8 horas con comidas por 5 días.",
            "Acetaminofén 500 mg: 1 comprimido cada 8 horas alternado si dolor.",
            "Dieta blanda baja en grasas, deambulación temprana, mantener herida seca y control en 7 días."
          ]
        }
      ],
      cie10: [
        { code: "K80.2", desc: "Cálculo de la vesícula biliar sin colecistitis" },
        { code: "K40.9", desc: "Hernia inguinal sin obstrucción ni gangrena" },
        { code: "K42.9", desc: "Hernia umbilical" },
        { code: "K35.8", desc: "Apendicitis aguda" },
        { code: "K64.9", desc: "Enfermedad hemorroidal" }
      ],
      hiddenBuiltins: ["densitometria"],
      customTemplates: [
        {
          id: "sp_cir_postop",
          shortLabel: "Postoperatorio",
          icon: "🩹",
          pillTitle: "INDICACIONES POSTOPERATORIAS Y CUIDADOS EN CASA",
          secondField: "diagnosis",
          sectionHeading: "Indicaciones al alta quirúrgica:",
          checksLabel: "Control:",
          checksOptions: ["En 7 días", "Retiro de puntos", "Resultado biopsia"],
          defaultText: "Paciente: {{paciente}}\n\n1. Mantener herida quirúrgica limpia y seca.\n2. Cumplir estrictamente la medicación analgésica y/o antibiótica prescrita.\n3. Dieta blanda progresiva y abundante hidratación.\n4. Evitar levantar objetos pesados o esfuerzos abdominales.\n\nSignos de alarma (contactar o acudir a emergencias): fiebre > 38°C, dolor abdominal intenso progresivo, vómitos persistentes, enrojecimiento o secreción purulenta por la herida.",
          snippetsText: "Faja abdominal | - Uso de faja abdominal de contención durante el día por 4 semanas.",
          supportsHistoryImport: false,
          isStructured: true
        }
      ]
    },

    dermatologia: {
      label: "Dermatología",
      shortName: "Dermatología",
      icon: "✨",
      line1: "DERMATOLOGÍA CLÍNICA",
      line2: "DERMATOLOGÍA ESTÉTICA Y QUIRÚRGICA",
      examSnippets: [
        { label: "Examen dermatológico", text: "Fototipo Fitzpatrick ___. Dermatosis localizada en ________ caracterizada por placas / pápulas / máculas de bordes definidos, sin signos de infección secundaria." },
        { label: "Dermatoscopía", text: "Dermatoscopía: patrón reticular regular simétrico, sin criterios dermatoscópicos de atipia." },
        { label: "Cuero cabelludo / Uñas", text: "Cuero cabelludo sin placas alopécicas ni descamación inflamatoria. Láminas ungueales íntegras." }
      ],
      docSnippets: {
        medicamentos: [
          { label: "Fotoprotección estricta", text: "Fotoprotección: Aplicar protector solar FPS 50+ de amplio espectro cada mañana y reaplicar cada 3 horas durante el día." }
        ],
        laboratorio: [
          { label: "Perfil Isotretinoína", text: "- Hemograma completo\n- Perfil hepático (AST, ALT, GGT, Bilirrubinas)\n- Perfil lipídico (Colesterol total y Triglicéridos)\n- Prueba de embarazo en sangre (Beta-hCG) en mujeres en edad fértil" },
          { label: "Perfil Alopecia / Acné", text: "- Hemograma completo\n- Ferritina sérica, Vitamina D (25-OH), Zinc sérico\n- TSH, T4 libre\n- Testosterona libre y total, DHEA-S, Prolactina" }
        ]
      },
      meds: [
        { name: "Protector Solar FPS 50+ toque seco", freq: "Aplicar en rostro y zonas expuestas c/3h", days: "uso diario permanente" },
        { name: "Gel limpiador facial syndet suave", freq: "Lavar rostro mañana y noche", days: "uso diario" },
        { name: "Adapaleno 0.1% gel", freq: "Aplicar capa fina nocturna (tamaño guisante)", days: "noches alternas" },
        { name: "Peróxido de Benzoilo 5% gel", freq: "Aplicar puntual en lesiones en la mañana", days: "por 4 semanas" },
        { name: "Doxiciclina 100 mg", freq: "1 comp c/12h con abundante agua (no acostarse 30 min)", days: "por 30 días" },
        { name: "Mometasona 0.1% crema", freq: "Aplicar capa fina 1 vez al día en lesiones", days: "por 7–10 días" },
        { name: "Terbinafina 1% crema", freq: "Aplicar c/12h en zona afectada", days: "por 14–21 días" },
        { name: "Ácido Azelaico 15% gel", freq: "Aplicar en la noche", days: "por 60 días" }
      ],
      packs: [
        {
          label: "Rutina Acné Leve-Moderado",
          items: [
            "MAÑANA: Lavar rostro con gel limpiador suave + Hidratante oil-free + Protector Solar FPS 50+ (reaplicar cada 3h).",
            "NOCHE: Lavar rostro + Adapaleno 0.1% gel en capa fina evitando contorno de ojos y labios.",
            "No manipular lesiones y acudir a control en 4 semanas."
          ]
        },
        {
          label: "Dermatitis / Barrera Cutánea",
          items: [
            "Baño corto con agua tibia usando limpiador syndet sin perfume.",
            "Emoliente reparador con ceramidas 2 veces al día sobre piel ligeramente húmeda.",
            "Corticoide tópico de potencia media solo en placas activas por 7 días."
          ]
        }
      ],
      cie10: [
        { code: "L70.0", desc: "Acné vulgar" },
        { code: "L20.9", desc: "Dermatitis atópica" },
        { code: "L21.9", desc: "Dermatitis seborreica" },
        { code: "L81.1", desc: "Melasma / Cloasma" },
        { code: "B35.9", desc: "Dermatofitosis / Micosis superficial" },
        { code: "L40.0", desc: "Psoriasis vulgar" },
        { code: "L64.9", desc: "Alopecia androgenética" }
      ],
      hiddenBuiltins: ["rayosx", "resonancia", "tomografia", "densitometria"],
      customTemplates: [
        {
          id: "sp_der_rutina",
          shortLabel: "Rutina Tópica",
          icon: "🧴",
          pillTitle: "RUTINA DERMATOLÓGICA Y FÓRMULA TÓPICA",
          secondField: "diagnosis",
          sectionHeading: "Esquema diario de cuidado cutáneo:",
          checksLabel: "Tipo de piel:",
          checksOptions: ["Grasa / Acnéica", "Mixta", "Seca / Sensible", "Manchas / Melasma"],
          defaultText: "RUTINA DE MAÑANA (AM):\n1. Limpieza: \n2. Tratamiento / Hidratación: \n3. Fotoprotección: Protector solar FPS 50+ cada 3 horas.\n\nRUTINA DE NOCHE (PM):\n1. Limpieza: \n2. Tratamiento nocturno: \n\nObservaciones: ",
          snippetsText: "Suspender si irrita | - Si presenta ardor o descamación intensa, espaciar aplicación a noches alternas y reforzar hidratación.",
          supportsHistoryImport: false,
          isStructured: true
        }
      ]
    },

    oftalmologia: {
      label: "Oftalmología",
      shortName: "Oftalmología",
      icon: "👁️",
      line1: "OFTALMOLOGÍA",
      line2: "CIRUGÍA OCULAR Y SEGMENTO ANTERIOR",
      examSnippets: [
        { label: "Agudeza y PIO", text: "AV sc: OD 20/___ | OI 20/___ — AV cc: OD 20/___ | OI 20/___. PIO (Goldmann): OD ___ mmHg | OI ___ mmHg." },
        { label: "Biomicroscopía", text: "Biomicroscopía (AO): párpados y pestañas sin alteraciones, conjuntiva clara, córnea transparente, cámara anterior formada y limpia, iris normocrómico, cristalino transparente." },
        { label: "Fondo de ojo", text: "Fondo de ojo (AO): papila de bordes definidos, excavación fisiológica 0.3, relación arterio-venosa conservada, mácula con brillo foveal presente, retina aplicada." }
      ],
      docSnippets: {
        medicamentos: [
          { label: "Higiene visual", text: "Recomendaciones: Aplicar regla 20-20-20 frente a pantallas, no frotar los ojos y respetar el intervalo de 5 minutos entre gotas diferentes." }
        ],
        laboratorio: [
          { label: "Preoperatorio Catarata", text: "- Hemograma completo\n- Glicemia en ayunas y HbA1c\n- Tiempos de coagulación (TP, TPT)\n- Evaluación preoperatoria" }
        ]
      },
      meds: [
        { name: "Carboximetilcelulosa 0.5% (Lágrimas artificiales)", freq: "1 gota en ambos ojos c/6h", days: "uso continuo" },
        { name: "Hialuronato de Sodio 0.4% sin conservantes", freq: "1 gota en ambos ojos c/4–6h", days: "por 30 días" },
        { name: "Olopatadina 0.2% colirio", freq: "1 gota en ambos ojos c/24h", days: "por 30 días" },
        { name: "Moxifloxacino 0.5% colirio", freq: "1 gota en ojo afectado c/6h", days: "por 7 días" },
        { name: "Tobramicina + Dexametasona colirio", freq: "1 gota c/6h (esquema descendente)", days: "por 7–10 días" },
        { name: "Latanoprost 0.005% colirio", freq: "1 gota en ambos ojos a las 9:00 PM", days: "uso continuo" }
      ],
      packs: [
        {
          label: "Ojo Seco / Fatiga Digital",
          items: [
            "Hialuronato de Sodio 0.4% sin conservantes: 1 gota en ambos ojos cada 4–6 horas.",
            "Higiene palpebral con compresas tibias en la noche y pausas visuales 20-20-20."
          ]
        },
        {
          label: "Conjuntivitis Alérgica",
          items: [
            "Olopatadina 0.2% colirio: 1 gota en ambos ojos cada 24 horas por 30 días.",
            "Lágrimas artificiales frías a demanda y evitar frotar los ojos."
          ]
        }
      ],
      cie10: [
        { code: "H52.1", desc: "Miopía" },
        { code: "H52.2", desc: "Astigmatismo" },
        { code: "H52.4", desc: "Presbicia" },
        { code: "H04.1", desc: "Síndrome de ojo seco" },
        { code: "H10.1", desc: "Conjuntivitis alérgica aguda" },
        { code: "H25.9", desc: "Catarata senil" },
        { code: "H40.1", desc: "Glaucoma primario de ángulo abierto" }
      ],
      hiddenBuiltins: ["rayosx", "tomografia", "densitometria"],
      customTemplates: [
        {
          id: "sp_oft_lentes",
          shortLabel: "Receta Lentes",
          icon: "👓",
          pillTitle: "RECETA ÓPTICA / PRESCRIPCIÓN DE LENTES",
          secondField: "diagnosis",
          sectionHeading: "Fórmula refractiva prescrita:",
          checksLabel: "Uso indicado:",
          checksOptions: ["Permanente", "Lejos", "Lectura / Cerca", "Progresivos", "Filtro Antirreflejo / Azul"],
          defaultText: "OJO DERECHO (OD):   Esf: ________   |   Cil: ________   |   Eje: ______°\nOJO IZQUIERDO (OI): Esf: ________   |   Cil: ________   |   Eje: ______°\n\nADICIÓN (ADD): ________   |   DISTANCIA PUPILAR (DP): ______ mm\n\nObservaciones ópticas:\n- ",
          snippetsText: "Antirreflejo + UV | - Material policarbonato con tratamiento antirreflejo y filtro UV400.\nControl anual | - Control oftalmológico en 12 meses.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    otorrino: {
      label: "Otorrinolaringología (ORL)",
      shortName: "Otorrino (ORL)",
      icon: "👂",
      line1: "OTORRINOLARINGOLOGÍA",
      line2: "CIRUGÍA DE CABEZA Y CUELLO",
      examSnippets: [
        { label: "Otoscopía", text: "Otoscopía bilateral: conductos auditivos externos permeables, membranas timpánicas íntegras, perladas, sin abombamiento ni derrame." },
        { label: "Rinoscopía", text: "Rinoscopía anterior: tabique nasal central, cornetes inferiores eutróficos, mucosa rosada, sin secreción purulenta ni pólipos." },
        { label: "Orofaringe y cuello", text: "Orofaringe sin exudados, amígdalas grado I-II, úvula central. Cuello sin adenopatías palpables." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Cavum", text: "- Radiografía lateral de cavum faríngeo." }
        ],
        tomografia: [
          { label: "TAC Senos Paranasales", text: "- Tomografía Computarizada de senos paranasales con cortes coronales y axiales simples." },
          { label: "TAC Oídos / Peñasco", text: "- Tomografía Computarizada de oídos / huesos temporales de alta resolución." }
        ],
        medicamentos: [
          { label: "Cuidados ORL", text: "Recomendaciones: Evitar exposición a humo y alérgenos, realizar lavados nasales diarios y no introducir hisopos en los oídos." }
        ],
        laboratorio: [
          { label: "Perfil Alergia / Preop ORL", text: "- Hemograma completo\n- IgE sérica total\n- TP, TPT, INR (si preoperatorio)" }
        ]
      },
      meds: [
        { name: "Mometasona spray nasal 50 mcg", freq: "2 disparos en cada fosa nasal c/24h", days: "por 30 días" },
        { name: "Desloratadina 5 mg (o Bilastina 20 mg)", freq: "1 comp al día", days: "por 14 días" },
        { name: "Montelukast 10 mg", freq: "1 comp en la noche", days: "por 30 días" },
        { name: "Amoxicilina/Clavulánico 875/125 mg", freq: "1 comp c/12h", days: "por 10 días" },
        { name: "Ciprofloxacino + Dexametasona gotas óticas", freq: "4 gotas en oído afectado c/12h", days: "por 7 días" },
        { name: "Betahistina 24 mg", freq: "1 comp c/12h con comidas", days: "por 30 días" }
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
          label: "Otitis Externa Aguda",
          items: [
            "Ciprofloxacino + Dexametasona gotas óticas: 4 gotas en oído afectado cada 12 horas por 7 días.",
            "Evitar entrada de agua al oído durante el baño y no manipular con hisopos."
          ]
        }
      ],
      cie10: [
        { code: "J30.4", desc: "Rinitis alérgica" },
        { code: "J01.9", desc: "Sinusitis aguda" },
        { code: "H60.9", desc: "Otitis externa" },
        { code: "H66.9", desc: "Otitis media" },
        { code: "H81.1", desc: "Vértigo paroxístico benigno" },
        { code: "J35.1", desc: "Hipertrofia de amígdalas / adenoides" }
      ],
      hiddenBuiltins: ["densitometria"],
      customTemplates: [
        {
          id: "sp_orl_audio",
          shortLabel: "Audiometría",
          icon: "🎧",
          pillTitle: "INDICACIÓN DE AUDIOMETRÍA / ESTUDIOS ORL",
          secondField: "diagnosis",
          sectionHeading: "Estudios audiológicos / endoscópicos solicitados:",
          checksLabel: "Estudios:",
          checksOptions: ["Audiometría Tonal", "Logoaudiometría", "Impedanciometría", "Nasofibrolaringoscopía"],
          defaultText: "Se solicita estudio audiológico completo para evaluación de paciente {{paciente}}:\n- Oído: Bilateral / Derecho / Izquierdo\n- Observaciones clínicas: ",
          snippetsText: "Tamizaje auditivo | - Audiometría tonal liminar y timpanometría bilateral.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    urologia: {
      label: "Urología",
      shortName: "Urología",
      icon: "💧",
      line1: "UROLOGÍA",
      line2: "CIRUGÍA UROLÓGICA Y ENDOUROLOGÍA",
      examSnippets: [
        { label: "Abdomen y puñopercusión", text: "Abdomen blando, depresible, sin globo vesical palpable. Puntos ureterales no dolorosos. Puñopercusión lumbar bilateral negativa." },
        { label: "Genitourinario", text: "Genitales externos normoconfigurados, testículos en bolsas escrotales sin masas ni dolor, sin varicocele clínico." }
      ],
      docSnippets: {
        tomografia: [
          { label: "UroTAC Simple (Litiasis)", text: "- Urotomografía Computarizada (UroTAC) simple protocolo litiasis sin contraste." },
          { label: "UroTAC con Contraste", text: "- Urotomografía Computarizada trifásica con contraste endovenoso." }
        ],
        resonancia: [
          { label: "RMN Multiparamétrica Próstata", text: "- Resonancia Magnética multiparamétrica de próstata (informe PI-RADS)." }
        ],
        laboratorio: [
          { label: "Chequeo Prostático", text: "- PSA Total y PSA Libre (con relación libre/total)\n- Creatinina y Urea\n- Examen general de orina\n- Hemograma completo" },
          { label: "Estudio Infección / Litiasis", text: "- Examen general de orina y Urocultivo con antibiograma\n- Creatinina, Ácido Úrico, Calcio sérico" }
        ]
      },
      meds: [
        { name: "Tamsulosina 0.4 mg", freq: "1 cáp después de la cena", days: "uso continuo" },
        { name: "Dutasterida + Tamsulosina 0.5/0.4 mg", freq: "1 cáp al día tras comida", days: "uso continuo" },
        { name: "Ciprofloxacino 500 mg", freq: "1 comp c/12h", days: "por 7 días" },
        { name: "Fosfomicina trometamol 3 g", freq: "1 sobre disuelto en agua al acostarse", days: "dosis única" },
        { name: "Citrato de Potasio 10 mEq", freq: "1 comp c/12h con comidas", days: "por 60 días" },
        { name: "Tadalafilo 5 mg", freq: "1 comp al día", days: "por 30 días" }
      ],
      packs: [
        {
          label: "Cólico Nefrítico / Litiasis",
          items: [
            "Tamsulosina 0.4 mg: 1 cápsula en la noche por 15 días (terapia expulsiva).",
            "Dexketoprofeno 25 mg: 1 comprimido cada 8 horas si dolor por 5 días.",
            "Hidratación oral abundante (2.5 L/día) y acudir a emergencias si fiebre o dolor intratable."
          ]
        }
      ],
      cie10: [
        { code: "N40", desc: "Hiperplasia benigna de la próstata" },
        { code: "N20.0", desc: "Cálculo del riñón (Nefrolitiasis)" },
        { code: "N39.0", desc: "Infección de vías urinarias" },
        { code: "N41.0", desc: "Prostatitis aguda" },
        { code: "N52.9", desc: "Disfunción eréctil" }
      ],
      hiddenBuiltins: ["densitometria"],
      customTemplates: [
        {
          id: "sp_uro_eco",
          shortLabel: "Eco Renal/Próst.",
          icon: "📡",
          pillTitle: "INDICACIÓN DE ECOGRAFÍA RENAL, VESICAL Y PROSTÁTICA",
          secondField: "diagnosis",
          sectionHeading: "Estudio sonográfico urológico solicitado:",
          checksLabel: "Evaluar:",
          checksOptions: ["Renal bilateral", "Vesical + Residuo postmiccional", "Prostática suprapúbica", "Testicular Doppler"],
          defaultText: "Indicaciones para el estudio:\n- Acudir con vejiga llena (tomar 4 vasos de agua 1 hora antes y no orinar).\n- Medir volumen prostático y residuo postmiccional.",
          snippetsText: "Doppler Testicular | - Ecografía testicular bilateral con Doppler color y maniobra de Valsalva.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    gastro: {
      label: "Gastroenterología",
      shortName: "Gastroenterología",
      icon: "🔬",
      line1: "GASTROENTEROLOGÍA",
      line2: "ENDOSCOPÍA DIGESTIVA",
      examSnippets: [
        { label: "Abdomen gastro", text: "Abdomen blando, depresible, leve dolor a la palpación en epigastrio sin defensa ni rebote, sin hepatomegalia ni esplenomegalia, ruidos hidroaéreos normoactivos." }
      ],
      docSnippets: {
        tomografia: [
          { label: "TAC Abdomen Trifásico", text: "- Tomografía Computarizada de abdomen y pelvis con contraste trifásico." }
        ],
        resonancia: [
          { label: "ColangioRMN", text: "- Colangiorresonancia magnética de vías biliares y páncreas." }
        ],
        medicamentos: [
          { label: "Medidas antirreflujo", text: "Medidas antirreflujo: Cenar al menos 3 horas antes de acostarse, elevar cabecera 15 cm, evitar grasas, café, alcohol, chocolate, menta y comidas copiosas." }
        ],
        laboratorio: [
          { label: "Perfil Hepático y H. pylori", text: "- Hemograma completo\n- AST (TGO), ALT (TGP), Fosfatasa Alcalina, GGT, Bilirrubinas (total/directa)\n- Amilasa y Lipasa\n- Antígeno de Helicobacter pylori en heces\n- Coprológico y sangre oculta en heces" }
        ]
      },
      meds: [
        { name: "Esomeprazol 40 mg", freq: "1 comp 30 min antes del desayuno", days: "por 28 días" },
        { name: "Pantoprazol 40 mg", freq: "1 comp en ayunas", days: "por 28 días" },
        { name: "Alginato de Sodio suspensión", freq: "10 mL después de comidas y al acostarse", days: "por 14 días" },
        { name: "Trimebutina 200 mg", freq: "1 comp c/8h antes de comidas", days: "por 21 días" },
        { name: "Rifaximina 550 mg", freq: "1 comp c/8h", days: "por 14 días" },
        { name: "Polietilenglicol 3350 (17 g)", freq: "1 sobre disuelto en agua al día", days: "por 14 días" }
      ],
      packs: [
        {
          label: "ERGE / Reflujo Gastroesofágico",
          items: [
            "Esomeprazol 40 mg: 1 comprimido 30 minutos antes del desayuno por 4 semanas.",
            "Alginato de Sodio: 10 mL después de la cena y al acostarse por 14 días.",
            "Medidas higiénico-dietéticas antirreflujo y evitar AINEs."
          ]
        }
      ],
      cie10: [
        { code: "K21.9", desc: "Enfermedad por reflujo gastroesofágico (ERGE)" },
        { code: "K29.7", desc: "Gastritis / Dispepsia" },
        { code: "K58.9", desc: "Síndrome de intestino irritable" },
        { code: "K76.0", desc: "Hígado graso (Esteatosis hepática)" },
        { code: "K59.0", desc: "Estreñimiento crónico" }
      ],
      hiddenBuiltins: ["rayosx", "densitometria"],
      customTemplates: [
        {
          id: "sp_gas_endo",
          shortLabel: "Endoscopía",
          icon: "🔬",
          pillTitle: "INDICACIÓN DE ENDOSCOPÍA / COLONOSCOPÍA",
          secondField: "diagnosis",
          sectionHeading: "Procedimiento endoscópico solicitado:",
          checksLabel: "Estudio:",
          checksOptions: ["Endoscopía Digestiva Alta", "Colonoscopía Total", "Con Biopsia / H. pylori", "Con Sedación"],
          defaultText: "Paciente: {{paciente}} ({{edad}})\nIndicación clínica: {{diagnostico}}\n\nPreparación básica:\n- Ayuno estricto de 8 horas (si es colonoscopía, cumplir preparación intestinal indicada por escrito).\n- Acudir acompañado(a) por un adulto responsable.",
          snippetsText: "Test Ureasa | - Incluir toma de biopsias gástricas protocolo Sydney / test de Helicobacter pylori.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    endocrino: {
      label: "Endocrinología y Diabetología",
      shortName: "Endocrinología",
      icon: "🧬",
      line1: "ENDOCRINOLOGÍA Y METABOLISMO",
      line2: "DIABETOLOGÍA Y TIROIDES",
      examSnippets: [
        { label: "Tiroides y metabólico", text: "Cuello: glándula tiroides no visible ni palpable (o discretamente aumentada sin nódulos dominantes), sin adenopatías. Sin acantosis nigricans. Pie diabético: pulsos pedios presentes, sensibilidad protectora conservada, sin lesiones." }
      ],
      docSnippets: {
        densitometria: [
          { label: "DMO Endocrinología", text: "Densitometría mineral ósea de columna lumbar, cadera y radio distal (evaluación de osteoporosis / metabolismo fosfocálcico)." }
        ],
        medicamentos: [
          { label: "Monitoreo glucémico", text: "Recomendaciones: Registrar glucemia capilar en ayunas y 2h postprandial, respetar horario de medicación tiroidea en ayunas estrictas con agua y seguir plan nutricional." }
        ],
        laboratorio: [
          { label: "Perfil Tiroideo", text: "- TSH ultrasensible\n- T4 libre y T3 libre\n- Anticuerpos Anti-TPO y Anti-Tiroglobulina" },
          { label: "Control Diabetes", text: "- Glicemia en ayunas\n- Hemoglobina Glicosilada (HbA1c)\n- Perfil lipídico completo\n- Creatinina, Urea y Microalbuminuria / Relación Albúmina-Creatinina" }
        ]
      },
      meds: [
        { name: "Levotiroxina 50 mcg", freq: "1 comp en ayunas estrictas (45 min antes de desayunar)", days: "uso continuo" },
        { name: "Metformina XR 1000 mg", freq: "1 comp con la cena", days: "uso continuo" },
        { name: "Empagliflozina 10 mg", freq: "1 comp en la mañana", days: "uso continuo" },
        { name: "Sitagliptina + Metformina 50/1000 mg", freq: "1 comp c/12h con comidas", days: "uso continuo" },
        { name: "Insulina Glargina 100 UI/mL", freq: "___ UI subcutáneas a la misma hora cada noche", days: "uso continuo" },
        { name: "Vitamina D3 4000 UI", freq: "1 cápsula diaria con comida principal", days: "por 90 días" }
      ],
      packs: [
        {
          label: "Control Hipotiroidismo",
          items: [
            "Levotiroxina ___ mcg: 1 comprimido diario en ayunas solo con agua, esperar 45 minutos para desayunar o tomar café.",
            "Control de TSH y T4 libre en 6–8 semanas."
          ]
        }
      ],
      cie10: [
        { code: "E11.9", desc: "Diabetes mellitus tipo 2" },
        { code: "E03.9", desc: "Hipotiroidismo" },
        { code: "E04.1", desc: "Nódulo tiroideo solitario" },
        { code: "E66.9", desc: "Obesidad" },
        { code: "R73.0", desc: "Prediabetes / Glucemia alterada en ayunas" },
        { code: "E55.9", desc: "Deficiencia de Vitamina D" }
      ],
      hiddenBuiltins: ["rayosx", "tomografia"],
      customTemplates: [
        {
          id: "sp_end_tiroides",
          shortLabel: "Eco Tiroidea",
          icon: "📡",
          pillTitle: "INDICACIÓN DE ECOGRAFÍA TIROIDEA (TI-RADS)",
          secondField: "diagnosis",
          sectionHeading: "Detalle del estudio solicitado:",
          checksLabel: "Incluir:",
          checksOptions: ["Doppler Color", "Clasificación ACR TI-RADS", "Ganglios cervicales"],
          defaultText: "Se solicita ecografía tiroidea de alta resolución con informe estandarizado ACR TI-RADS y valoración de cadenas ganglionares cervicales.",
          snippetsText: "PAAF guiada | - Punción aspiración con aguja fina (PAAF) guiada por ecografía de nódulo tiroideo.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    neumologia: {
      label: "Neumología",
      shortName: "Neumología",
      icon: "🫁",
      line1: "NEUMOLOGÍA",
      line2: "MEDICINA RESPIRATORIA Y DEL SUEÑO",
      examSnippets: [
        { label: "Auscultación pulmonar", text: "Tórax normoconfigurado, sin uso de musculatura accesoria. Murmullo vesicular audible bilateral sin sibilancias, roncus ni crepitantes. Saturación O₂ conservada." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Tórax PA y Lat", text: "- Radiografía de tórax PA y Lateral en inspiración profunda." }
        ],
        tomografia: [
          { label: "TACAR de Tórax", text: "- Tomografía Computarizada de Tórax de Alta Resolución (TACAR) simple." }
        ],
        medicamentos: [
          { label: "Técnica inhalatoria", text: "Recordatorio: Enjuagar la boca con agua y escupir después de cada inhalación con corticoides para prevenir disfonía o candidiasis oral." }
        ],
        laboratorio: [
          { label: "Perfil Respiratorio / Alergia", text: "- Hemograma completo (con recuento de eosinófilos)\n- IgE total\n- PCR cuantitativa\n- Baciloscopía / Cultivo de esputo (si tos crónica)" }
        ]
      },
      meds: [
        { name: "Budesonida + Formoterol 160/4.5 mcg", freq: "1 inhalación c/12h", days: "por 30 días" },
        { name: "Salbutamol 100 mcg inhalador", freq: "2 puff c/6h si disnea o sibilancias", days: "rescate" },
        { name: "Montelukast 10 mg", freq: "1 comp en la noche", days: "por 30 días" },
        { name: "Tiotropio 18 mcg / 2.5 mcg", freq: "1 dosis cada 24 horas", days: "uso continuo" },
        { name: "Prednisona 20 mg", freq: "2 comp en la mañana con desayuno", days: "por 5 días" },
        { name: "Acetilcisteína 600 mg", freq: "1 sobre disuelto en agua al día", days: "por 10 días" }
      ],
      packs: [
        {
          label: "Control Asma Bronquial",
          items: [
            "Budesonida + Formoterol 160/4.5 mcg: 1 inhalación cada 12 horas (enjuagar boca después).",
            "Evitar humo de tabaco, polvo doméstico y aerosoles irritantes. Acudir a control con espirometría."
          ]
        }
      ],
      cie10: [
        { code: "J45.9", desc: "Asma bronquial" },
        { code: "J44.9", desc: "EPOC" },
        { code: "J18.9", desc: "Neumonía adquirida en la comunidad" },
        { code: "J20.9", desc: "Bronquitis aguda" },
        { code: "G47.3", desc: "Apnea obstructiva del sueño" }
      ],
      hiddenBuiltins: ["densitometria", "resonancia"],
      customTemplates: [
        {
          id: "sp_neu_espiro",
          shortLabel: "Espirometría",
          icon: "💨",
          pillTitle: "INDICACIÓN DE ESPIROMETRÍA / FUNCIÓN PULMONAR",
          secondField: "diagnosis",
          sectionHeading: "Estudio funcional respiratorio solicitado:",
          checksLabel: "Modalidad:",
          checksOptions: ["Espirometría basal", "Con prueba broncodilatadora", "DLCO / Volúmenes", "Polisomnografía"],
          defaultText: "Indicaciones previas:\n- No fumar 24 horas antes ni ingerir bebidas con cafeína el día del estudio.\n- Suspender broncodilatadores de acción corta 6 horas antes si su condición lo permite.",
          snippetsText: "Espirometría pre/post BD | - Espirometría forzada basal y post-broncodilatador (Salbutamol 400 mcg).",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    neurologia: {
      label: "Neurología / Neurocirugía",
      shortName: "Neurología",
      icon: "🧠",
      line1: "NEUROLOGÍA CLÍNICA",
      line2: "EVALUACIÓN NEUROLÓGICA INTEGRAL",
      examSnippets: [
        { label: "Neurológico completo", text: "Vigil, orientado en 3 esferas, lenguaje fluente y coherente. Pares craneales II–XII íntegros. Fuerza muscular 5/5 en las 4 extremidades, tono y trofismo conservados, ROT 2+/4 simétricos, plantar flexor bilateral. Sensibilidad y coordinación (dedo-nariz) conservadas. Romberg negativo, marcha normal." }
      ],
      docSnippets: {
        resonancia: [
          { label: "RMN Cerebral", text: "- Resonancia Magnética cerebral (protocolo cefalea / epilepsia / isquemia)." },
          { label: "AngioRMN Cerebral", text: "- Angiorresonancia magnética de vasos intracraneales." },
          { label: "RMN Columna", text: "- Resonancia Magnética de columna cervical / lumbar." }
        ],
        tomografia: [
          { label: "TAC Cráneo Simple", text: "- Tomografía Computarizada de cráneo simple." }
        ],
        medicamentos: [
          { label: "Diario de cefalea / crisis", text: "Recomendaciones: Llevar calendario de episodios (fecha, duración y desencadenantes), mantener higiene de sueño regular y no suspender medicación bruscamente." }
        ],
        laboratorio: [
          { label: "Perfil Neuropatía / Cognitivo", text: "- Hemograma completo\n- Vitamina B12 y Ácido Fólico\n- TSH y T4 libre\n- Glicemia y HbA1c\n- Perfil hepático y renal" }
        ]
      },
      meds: [
        { name: "Sumatriptán 50 mg", freq: "1 comp al inicio de la crisis migrañosa", days: "rescate (máx 2/día)" },
        { name: "Topiramato 25–50 mg", freq: "1 comp en la noche", days: "uso continuo" },
        { name: "Pregabalina 75 mg", freq: "1 cáp c/12h o en la noche", days: "por 30 días" },
        { name: "Levetiracetam 500 mg", freq: "1 comp c/12h", days: "uso continuo" },
        { name: "Amitriptilina 25 mg", freq: "1/2 a 1 comp en la noche", days: "por 30 días" },
        { name: "Citicolina 500 mg", freq: "1 comp c/12h", days: "por 30 días" }
      ],
      packs: [
        {
          label: "Manejo de Migraña",
          items: [
            "Crisis aguda: Sumatriptán 50 mg (o Naproxeno 550 mg) al inicio del dolor.",
            "Llevar diario de cefaleas, hidratación adecuada, horarios regulares de sueño y evitar ayunos prolongados."
          ]
        }
      ],
      cie10: [
        { code: "G43.9", desc: "Migraña" },
        { code: "G44.2", desc: "Cefalea tensional" },
        { code: "G40.9", desc: "Epilepsia" },
        { code: "G56.0", desc: "Síndrome del túnel carpiano" },
        { code: "G62.9", desc: "Polineuropatía" },
        { code: "I63.9", desc: "Enfermedad cerebrovascular isquémica" }
      ],
      hiddenBuiltins: ["densitometria"],
      customTemplates: [
        {
          id: "sp_neuro_eeg",
          shortLabel: "EEG / EMG",
          icon: "⚡",
          pillTitle: "INDICACIÓN DE ELECTROENCEFALOGRAMA / ELECTROMIOGRAFÍA",
          secondField: "diagnosis",
          sectionHeading: "Estudio neurofisiológico solicitado:",
          checksLabel: "Estudio:",
          checksOptions: ["EEG Vigilia", "EEG con Privación de Sueño", "Electromiografía (EMG)", "Velocidad de Conducción"],
          defaultText: "Paciente: {{paciente}} ({{edad}})\nDiagnóstico / Sospecha clínica: {{diagnostico}}\n\nDetalle del estudio solicitado:\n- ",
          snippetsText: "EMG Miembros Sup | - Electromiografía y velocidades de conducción nerviosa de ambos miembros superiores (descarte túnel carpiano / radiculopatía).\nEMG Miembros Inf | - Electromiografía y velocidades de conducción nerviosa de miembros inferiores.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    psiquiatria: {
      label: "Psiquiatría / Psicología Clínica",
      shortName: "Salud Mental",
      icon: "🧩",
      line1: "PSIQUIATRÍA Y SALUD MENTAL",
      line2: "EVALUACIÓN Y PSICOTERAPIA CLÍNICA",
      examSnippets: [
        { label: "Examen mental", text: "Apariencia aseada y acorde, actitud colaboradora. Consciente y orientado en persona, tiempo y espacio. Lenguaje coherente y de ritmo normal. Pensamiento lógico sin alteraciones del contenido ni sensoperceptivas. Afecto eutímico/ansioso congruente. Juicio e introspección conservados. Niega ideación autolítica o heterolítica." }
      ],
      docSnippets: {
        medicamentos: [
          { label: "Higiene del sueño", text: "Pautas de higiene del sueño: Mantener horarios fijos para dormir y despertar, evitar pantallas 1 hora antes de dormir, no consumir cafeína después de las 2:00 PM y no suspender medicación sin supervisión médica." }
        ],
        laboratorio: [
          { label: "Descarte orgánico", text: "- Hemograma completo\n- TSH y T4 libre\n- Vitamina B12 y Vitamina D\n- Perfil hepático y renal" }
        ]
      },
      meds: [
        { name: "Sertralina 50 mg", freq: "1 comp después del desayuno", days: "uso continuo (control 30d)" },
        { name: "Escitalopram 10 mg", freq: "1 comp en la mañana", days: "uso continuo (control 30d)" },
        { name: "Fluoxetina 20 mg", freq: "1 cáp en la mañana", days: "uso continuo" },
        { name: "Venlafaxina XR 75 mg", freq: "1 cáp con el desayuno", days: "uso continuo" },
        { name: "Quetiapina 25 mg", freq: "1 comp 30 min antes de dormir", days: "por 30 días" },
        { name: "Melatonina 3–5 mg", freq: "1 comp 45 min antes de dormir", days: "por 30 días" }
      ],
      packs: [
        {
          label: "Ansiedad + Higiene del Sueño",
          items: [
            "Escitalopram 10 mg: 1/2 comprimido diario los primeros 5 días, luego 1 comprimido diario en la mañana.",
            "Respiración diafragmática 10 minutos diarios, rutina regular de sueño y seguimiento en 3 semanas."
          ]
        }
      ],
      cie10: [
        { code: "F41.1", desc: "Trastorno de ansiedad generalizada" },
        { code: "F32.9", desc: "Episodio depresivo" },
        { code: "G47.0", desc: "Trastorno del sueño / Insomnio" },
        { code: "F43.2", desc: "Trastorno de adaptación / Estrés" },
        { code: "F90.0", desc: "Trastorno por déficit de atención (TDAH)" }
      ],
      hiddenBuiltins: ["rayosx", "tomografia", "densitometria", "resonancia"],
      customTemplates: [
        {
          id: "sp_psi_plan",
          shortLabel: "Plan Terapéutico",
          icon: "📝",
          pillTitle: "PLAN TERAPÉUTICO Y RECOMENDACIONES",
          secondField: "diagnosis",
          sectionHeading: "Objetivos y pautas terapéuticas:",
          checksLabel: "Seguimiento:",
          checksOptions: ["Semanal", "Quincenal", "Mensual"],
          defaultText: "Paciente: {{paciente}}\n\nPautas y ejercicios entre sesiones:\n1. \n2. \n\nPróxima sesión de seguimiento: ",
          snippetsText: "Higiene sueño | - Establecer rutina fija de descanso nocturno sin pantallas 60 min antes.\nRegistro emocional | - Llevar registro breve de situaciones detonantes, pensamientos y respuesta emocional.",
          supportsHistoryImport: false,
          isStructured: true
        }
      ]
    },

    fisiatria: {
      label: "Fisiatría y Rehabilitación",
      shortName: "Fisiatría / Rehab.",
      icon: "🏃",
      line1: "MEDICINA FÍSICA Y REHABILITACIÓN",
      line2: "TERAPIA FÍSICA Y MANEJO DEL DOLOR",
      examSnippets: [
        { label: "Osteomuscular funcional", text: "Marcha independiente. Arcos de movilidad articular evaluados, tono muscular conservado, fuerza muscular 5/5 global, sensibilidad superficial y profunda intacta." }
      ],
      docSnippets: {
        rayosx: [
          { label: "Rx Articular / Columna", text: "- Radiografía AP y Lateral de región afectada en carga." }
        ],
        resonancia: [
          { label: "RMN Musculoesquelética", text: "- Resonancia Magnética de región articular / columna simple." }
        ],
        medicamentos: [
          { label: "Pautas rehabilitación", text: "Recomendaciones: Cumplir plan de ejercicios domiciliarios diarios, ergonomía laboral y aplicar medios físicos según tolerancia." }
        ]
      },
      meds: [
        { name: "Celecoxib 200 mg", freq: "1 cáp c/12h", days: "por 7 días" },
        { name: "Ciclobenzaprina 10 mg", freq: "1 comp en la noche", days: "por 7 días" },
        { name: "Pregabalina 75 mg", freq: "1 cáp en la noche", days: "por 30 días" },
        { name: "Diclofenaco gel tópico 1%", freq: "Aplicar con masaje suave c/8h", days: "por 10 días" }
      ],
      packs: [
        {
          label: "Dolor Miofascial / Rehabilitación",
          items: [
            "Diclofenaco gel tópico: aplicar 3 veces al día en zona dolorosa.",
            "Compresas tibias 15 minutos antes de realizar estiramientos suaves diarios."
          ]
        }
      ],
      cie10: [
        { code: "M54.5", desc: "Lumbalgia mecánica" },
        { code: "M79.1", desc: "Síndrome de dolor miofascial" },
        { code: "M75.1", desc: "Tendinopatía del manguito rotador" },
        { code: "M17.9", desc: "Osteoartrosis de rodilla" },
        { code: "Z50.1", desc: "Atención que implica terapia física" }
      ],
      hiddenBuiltins: [],
      customTemplates: [
        {
          id: "sp_fis_plan",
          shortLabel: "Plan Fisioterapia",
          icon: "🏃",
          pillTitle: "PRESCRIPCIÓN DE FISIOTERAPIA Y REHABILITACIÓN",
          secondField: "diagnosis",
          sectionHeading: "Protocolo de terapia física:",
          checksLabel: "Ciclo:",
          checksOptions: ["10 sesiones", "15 sesiones", "20 sesiones"],
          defaultText: "Paciente: {{paciente}} | Diagnóstico: {{diagnostico}}\n\n1. Medios físicos (termoterapia / crioterapia según fase).\n2. Electroanalgesia (TENS) y ultrasonido terapéutico.\n3. Cinesiterapia activa asistida y fortalecimiento progresivo.\n4. Reeducación postural y plan domiciliario.\n\nReevaluación médica al completar el ciclo.",
          snippetsText: "Core lumbar | - Ejercicios de estabilización lumbo-pélvica y estiramiento de isquiotibiales.\nHombro | - Ejercicios pendulares de Codman y fortalecimiento escapular.",
          supportsHistoryImport: false,
          isStructured: false
        }
      ]
    },

    nutricion: {
      label: "Nutrición Clínica y Dietética",
      shortName: "Nutrición Clínica",
      icon: "🥗",
      line1: "NUTRICIÓN CLÍNICA Y DIETÉTICA",
      line2: "PLANIFICACIÓN ALIMENTARIA",
      examSnippets: [
        { label: "Evaluación nutricional", text: "Evaluación antropométrica registrada (Peso, Talla, IMC). Circunferencia abdominal: ___ cm. Composición corporal: % grasa ___% | Masa muscular ___ kg." }
      ],
      docSnippets: {
        laboratorio: [
          { label: "Perfil Nutricional / Metabólico", text: "- Hemograma completo\n- Glicemia en ayunas, Insulina basal (HOMA-IR), HbA1c\n- Perfil lipídico completo\n- Perfil hepático y ácido úrico\n- TSH, Vitamina D (25-OH), Vitamina B12, Ferritina" }
        ]
      },
      meds: [
        { name: "Omega 3 (EPA/DHA) 1000 mg", freq: "1 cápsula con almuerzo", days: "por 60 días" },
        { name: "Vitamina D3 2000 UI", freq: "1 cápsula con comida principal", days: "por 60 días" },
        { name: "Citrato de Magnesio 400 mg", freq: "1 cápsula en la noche", days: "por 30 días" },
        { name: "Probiótico multicepa", freq: "1 cápsula al día", days: "por 30 días" }
      ],
      packs: [
        {
          label: "Hábitos Base Saludables",
          items: [
            "Hidratación mínima: 2 a 2.5 litros de agua al día.",
            "Plato equilibrado: 1/2 vegetales, 1/4 proteína magra y 1/4 carbohidrato complejo.",
            "Actividad física combinada (fuerza + caminata) 4 veces por semana."
          ]
        }
      ],
      cie10: [
        { code: "E66.9", desc: "Sobrepeso / Obesidad" },
        { code: "E78.5", desc: "Dislipidemia" },
        { code: "R73.0", desc: "Resistencia a la insulina / Prediabetes" },
        { code: "E11.9", desc: "Diabetes mellitus tipo 2" },
        { code: "Z71.3", desc: "Consulta para asesoramiento y vigilancia dietética" }
      ],
      hiddenBuiltins: ["rayosx", "resonancia", "tomografia", "densitometria"],
      customTemplates: [
        {
          id: "sp_nut_plan",
          shortLabel: "Plan Nutricional",
          icon: "🥗",
          pillTitle: "PLAN NUTRICIONAL PERSONALIZADO",
          secondField: "diagnosis",
          sectionHeading: "Distribución alimentaria diaria:",
          checksLabel: "Objetivo:",
          checksOptions: ["Control de peso", "Control glucémico", "Hiposódica", "Ganancia muscular"],
          defaultText: "Paciente: {{paciente}}\n\nDESAYUNO:\n- \n\nALMUERZO:\n- \n\nMERIENDA:\n- \n\nCENA:\n- \n\nHidratación y pautas: Mínimo 2 L de agua/día. Evitar bebidas azucaradas y ultraprocesados.",
          snippetsText: "Regla plato | - Distribuir el plato: 50% vegetales, 25% proteína magra, 25% carbohidrato complejo.",
          supportsHistoryImport: false,
          isStructured: true
        }
      ]
    },

    otra: {
      label: "Otra Especialidad Médica (Personalizable)",
      shortName: "Otra Especialidad",
      icon: "⚕️",
      line1: "ESPECIALISTA MÉDICO",
      line2: "",
      examSnippets: [
        { label: "Examen general", text: "Paciente consciente, orientado, afebril, normohidratado, en buenas condiciones generales." }
      ],
      docSnippets: {
        rayosx: [{ label: "Rx Simple", text: "- Radiografía simple de región anatómica solicitada." }],
        resonancia: [{ label: "RMN Región", text: "- Resonancia Magnética de región solicitada." }],
        tomografia: [{ label: "TAC Región", text: "- Tomografía Computarizada de región solicitada." }],
        laboratorio: [{ label: "Perfil Básico", text: "- Hemograma completo\n- Glicemia, Urea, Creatinina\n- Perfil lipídico\n- Examen general de orina" }]
      },
      meds: [
        { name: "Acetaminofén 500 mg", freq: "1 comp c/8h si dolor o fiebre", days: "por 5 días" },
        { name: "Omeprazol 20 mg", freq: "1 cáp en ayunas", days: "por 14 días" }
      ],
      packs: [],
      cie10: [
        { code: "Z00.0", desc: "Examen médico general" },
        { code: "R52", desc: "Dolor, no clasificado en otra parte" }
      ],
      hiddenBuiltins: [],
      customTemplates: []
    }
  };

  // ==================== 2. EXPANDIR CONFIG.SPECIALTIES INMEDIATAMENTE ====================
  function registerAllSpecialtiesInConfig() {
    Object.entries(SPECIALTY_PROFILES).forEach(([key, prof]) => {
      CONFIG.SPECIALTIES[key] = {
        label: prof.label,
        line1: prof.line1,
        line2: prof.line2,
        snippets: prof.examSnippets || []
      };
    });
  }
  registerAllSpecialtiesInConfig();

  // ==================== 3. UTILIDADES Y SEGURIDAD ====================
  function canonicalEmail(email) {
    const clean = String(email || "").trim().toLowerCase();
    const parts = clean.split("@");
    if (parts.length !== 2) return clean;
    const domain = parts[1] === "googlemail.com" ? "gmail.com" : parts[1];
    const local = domain === "gmail.com" ? parts[0].replace(/\./g, "") : parts[0];
    return `${local}@${domain}`;
  }

  function isVerifiedOwner(ws) {
    if (!ws || !Drive || typeof Drive.hasSession !== "function" || !Drive.hasSession()) return false;
    const gUser = typeof Drive.getUser === "function" ? Drive.getUser() : null;
    const authEmail = (gUser && gUser.email) ? gUser.email : "";
    const ownerCanon = canonicalEmail(CONFIG.OWNER_EMAIL);
    if (canonicalEmail(authEmail) === ownerCanon) return true;
    if ((!authEmail || authEmail === "medico@gmail.com") && canonicalEmail(ws.accountEmail) === ownerCanon) return true;
    return false;
  }

  function getActiveSpecKey(ws) {
    const k = (ws && ws.profile && ws.profile.specialtyKey) || "general";
    return SPECIALTY_PROFILES[k] ? k : "general";
  }

  function getActiveSpecProfile(ws) {
    return SPECIALTY_PROFILES[getActiveSpecKey(ws)] || SPECIALTY_PROFILES.general;
  }

  function ensureSpecialtyData(ws) {
    if (!ws) return null;
    if (!ws.specialtyData || typeof ws.specialtyData !== "object") {
      ws.specialtyData = { customMeds: [], customPacks: [], medLabs: {}, includeLabInRx: true };
    }
    const sd = ws.specialtyData;
    if (!Array.isArray(sd.customMeds)) sd.customMeds = [];
    if (!Array.isArray(sd.customPacks)) sd.customPacks = [];
    if (!sd.medLabs || typeof sd.medLabs !== "object") sd.medLabs = {};
    if (typeof sd.includeLabInRx !== "boolean") sd.includeLabInRx = true;
    return sd;
  }

  // ==================== 4. ADAPTACIÓN DINÁMICA DE ATAJOS Y PLANTILLAS POR ESPECIALIDAD ====================
  function applySpecialtySnippetsToTemplates(ws) {
    if (!ws) return;
    const spec = getActiveSpecProfile(ws);
    const tp = ws.templatePrefs || {};
    const docSnips = spec.docSnippets || {};

    ["rayosx", "resonancia", "tomografia", "densitometria", "medicamentos", "laboratorio", "certificado"].forEach((tplKey) => {
      // Si el médico editó manualmente esa plantilla en "Gestionar Plantillas", respetamos sus atajos propios
      if (tp.overrides && tp.overrides[tplKey]) return;
      if (!Templates.TEMPLATE_META[tplKey]) return;
      if (Array.isArray(docSnips[tplKey])) {
        Templates.TEMPLATE_META[tplKey].snippets = docSnips[tplKey].map((s) => ({ label: s.label, text: s.text }));
      } else if (tplKey !== "certificado") {
        // Evitar que se queden atajos de columna en especialidades que no los definieron
        Templates.TEMPLATE_META[tplKey].snippets = [];
      }
    });
  }

  function hookDesignerRefresh() {
    const D = window.MedDeskApp.Designer;
    if (!D || D._specialtySnippetsHooked) return;
    D._specialtySnippetsHooked = true;
    const origRefresh = D.refresh;
    D.refresh = function (ws) {
      origRefresh(ws);
      applySpecialtySnippetsToTemplates(ws || API.getWorkspace());
    };
  }

  function applyFullSpecialtyPack(ws, specKey, opts = {}) {
    if (!ws || !SPECIALTY_PROFILES[specKey]) return;
    const prof = SPECIALTY_PROFILES[specKey];
    const owner = isVerifiedOwner(ws);

    ws.profile.specialtyKey = specKey;
    if (opts.updateHeaders) {
      ws.profile.specLine1 = prof.line1;
      ws.profile.specLine2 = prof.line2;
    }

    if (opts.applyTemplates !== false) {
      if (!ws.templatePrefs || typeof ws.templatePrefs !== "object") {
        ws.templatePrefs = { custom: [], overrides: {}, hidden: {} };
      }
      if (!Array.isArray(ws.templatePrefs.custom)) ws.templatePrefs.custom = [];
      if (!ws.templatePrefs.hidden || typeof ws.templatePrefs.hidden !== "object") ws.templatePrefs.hidden = {};

      // Reemplazar solo las plantillas automáticas de especialidad anterior (NUNCA borrar las creadas manualmente por el médico)
      ws.templatePrefs.custom = ws.templatePrefs.custom.filter((c) => !c.fromSpecialtyPack);

      (prof.customTemplates || []).forEach((ct) => {
        if (!ws.templatePrefs.custom.some((existing) => existing.id === ct.id)) {
          ws.templatePrefs.custom.push(
            Object.assign({}, ct, {
              fromSpecialtyPack: true,
              createdAt: new Date().toISOString()
            })
          );
        }
      });

      // Ajustar visibilidad sugerida de plantillas (sin alterar las del propietario si no lo pide explícitamente)
      if (!owner || opts.forceHidden) {
        const prevAutoHidden = Array.isArray(ws.templatePrefs.autoHiddenKeys) ? ws.templatePrefs.autoHiddenKeys : [];
        prevAutoHidden.forEach((k) => { delete ws.templatePrefs.hidden[k]; });
        const nextHidden = Array.isArray(prof.hiddenBuiltins) ? [...prof.hiddenBuiltins] : [];
        nextHidden.forEach((k) => { ws.templatePrefs.hidden[k] = true; });
        ws.templatePrefs.autoHiddenKeys = nextHidden;
      }
    }

    if (window.MedDeskApp.Designer && typeof window.MedDeskApp.Designer.refresh === "function") {
      window.MedDeskApp.Designer.refresh(ws);
    } else {
      applySpecialtySnippetsToTemplates(ws);
    }

    if (typeof API.applyBrandTheme === "function") API.applyBrandTheme();
    refreshSpecialtyWidgets(ws);
    try { window.dispatchEvent(new CustomEvent("meddesk:specialty-changed", { detail: { specKey } })); } catch (e) {}
  }

  // ==================== 5. ESTILOS CSS DEL MÓDULO ====================
  function injectOnboardingStyles() {
    if (document.getElementById("mod-spec-onb-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-spec-onb-styles";
    style.textContent = `
      .onb-overlay {
        position: fixed; inset: 0; z-index: 9500;
        background: radial-gradient(circle at top right, #1a447a 0%, #0c2951 55%, #071b36 100%);
        overflow-y: auto; padding: 1.4rem 1rem;
        display: flex; align-items: flex-start; justify-content: center;
      }
      .onb-card {
        width: 100%; max-width: 860px; background: #ffffff; border-radius: 16px;
        box-shadow: 0 28px 70px rgba(0, 0, 0, 0.42); overflow: hidden; margin: auto 0;
      }
      .onb-top-navy { height: 9px; background: #0c2951; }
      .onb-top-gold { height: 3px; background: #bb964f; margin-top: 2px; }
      .onb-header {
        padding: 1.25rem 1.65rem 1rem; border-bottom: 1px solid var(--border-color);
        display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap;
      }
      .onb-steps { display: flex; gap: 0.45rem; flex-wrap: wrap; }
      .onb-step-pill {
        padding: 4px 11px; border-radius: 99px; font-size: 0.74rem; font-weight: 700;
        background: #f1f5f9; color: #64748b;
      }
      .onb-step-pill.active { background: #0c2951; color: #ffffff; }
      .onb-step-pill.done { background: #ecfdf5; color: #059669; }
      .onb-body { padding: 1.3rem 1.65rem 1.5rem; }
      .onb-spec-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.58rem;
        max-height: 315px; overflow-y: auto; padding-right: 4px; margin-bottom: 1rem;
      }
      .onb-spec-btn {
        border: 1.6px solid var(--border-color); border-radius: 10px; padding: 0.65rem 0.72rem;
        background: #ffffff; cursor: pointer; text-align: left; display: flex; align-items: center;
        gap: 0.55rem; font-family: inherit; transition: all 0.13s ease;
      }
      .onb-spec-btn:hover { border-color: #0c2951; background: #f8fafc; }
      .onb-spec-btn.active {
        border-color: #0c2951; background: #eff5fc;
        box-shadow: 0 0 0 2px rgba(12, 41, 81, 0.14);
      }
      .onb-spec-icon { font-size: 1.35rem; flex-shrink: 0; }
      .onb-spec-btn strong { display: block; font-size: 0.81rem; color: #0c2951; line-height: 1.2; }
      .onb-spec-btn span { display: block; font-size: 0.69rem; color: #64748b; margin-top: 2px; line-height: 1.2; }
      .onb-preview-box {
        background: #fffdf9; border: 1px solid rgba(187, 150, 79, 0.55); border-left: 4px solid #bb964f;
        border-radius: 8px; padding: 0.8rem 1rem; font-size: 0.8rem; color: #334155;
      }
      .onb-footer {
        padding: 1rem 1.65rem; border-top: 1px solid var(--border-color); background: #f8fafc;
        display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;
      }
      .onb-theme-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.65rem; margin-bottom: 1rem; }
      .onb-theme-opt {
        border: 1.6px solid var(--border-color); border-radius: 10px; padding: 0.75rem 0.85rem;
        background: #ffffff; cursor: pointer; text-align: left; font-family: inherit;
      }
      .onb-theme-opt.active { border-color: #0c2951; background: #eff5fc; box-shadow: 0 0 0 2px rgba(12, 41, 81, 0.14); }
      .onb-theme-opt strong { display: block; font-size: 0.85rem; color: #0c2951; }
      .onb-theme-opt span { display: block; font-size: 0.74rem; color: #64748b; margin-top: 2px; }

      /* Widgets dentro de Receta y Diagnóstico */
      .sp-rx-panel {
        margin-top: 0.7rem; padding-top: 0.7rem; border-top: 1px dashed #cbd5e1;
      }
      .sp-rx-title {
        font-size: 0.75rem; font-weight: 700; color: var(--doc-primary);
        display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; margin-bottom: 0.45rem;
      }
      .sp-chip-list { display: flex; flex-wrap: wrap; gap: 0.32rem; margin-bottom: 0.5rem; }
      .sp-med-chip {
        border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a;
        border-radius: 99px; padding: 0.22rem 0.6rem; font-size: 0.72rem; font-weight: 500;
        cursor: pointer; font-family: inherit; transition: all 0.12s;
      }
      .sp-med-chip:hover { border-color: var(--doc-primary); background: var(--doc-primary); color: #ffffff; }
      .sp-pack-chip {
        border: 1px solid rgba(187, 150, 79, 0.65); background: #fffdf5; color: var(--doc-primary);
        border-radius: 99px; padding: 0.24rem 0.68rem; font-size: 0.73rem; font-weight: 700;
        cursor: pointer; font-family: inherit;
      }
      .sp-pack-chip:hover { background: var(--doc-accent); color: #ffffff; border-color: var(--doc-accent); }
      .sp-cie-bar { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.35rem; margin-bottom: 0.45rem; }
      .sp-cie-chip {
        border: 1px solid #bfdbfe; background: #eff6ff; color: #1e3a8a;
        border-radius: 99px; padding: 2px 8px; font-size: 0.71rem; font-weight: 600;
        cursor: pointer; font-family: inherit;
      }
      .sp-cie-chip:hover { background: #1e3a8a; color: #ffffff; border-color: #1e3a8a; }
      .sp-ped-calc {
        background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px;
        padding: 0.65rem 0.75rem; margin-top: 0.55rem; font-size: 0.76rem;
      }
      .sp-dash-spec-btn {
        background: rgba(255, 255, 255, 0.16); color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.36); border-radius: 99px;
        padding: 0.34rem 0.8rem; font-size: 0.76rem; font-weight: 600;
        cursor: pointer; font-family: inherit;
      }
      .sp-dash-spec-btn:hover { background: rgba(255, 255, 255, 0.28); }

      @media (max-width: 780px) {
        .onb-spec-grid { grid-template-columns: repeat(2, 1fr); }
        .onb-theme-grid { grid-template-columns: 1fr; }
        .onb-header, .onb-body, .onb-footer { padding-left: 1.05rem; padding-right: 1.05rem; }
      }
      @media (max-width: 520px) {
        .onb-spec-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== 6. ASISTENTE DE BIENVENIDA EN 3 PASOS (ONBOARDING) ====================
  function openOnboardingWizard(ws, isForcedFirstTime) {
    if (!ws) return;
    const existing = document.getElementById("meddesk-onboarding-overlay");
    if (existing) existing.remove();

    const owner = isVerifiedOwner(ws);
    let step = 1;
    let searchQ = "";

    const draft = {
      specialtyKey: getActiveSpecKey(ws),
      doctorName: ws.profile.doctorName || "DR. NOMBRE DEL MÉDICO",
      specLine1: ws.profile.specLine1 || "",
      specLine2: ws.profile.specLine2 || "",
      license: ws.profile.license || "",
      city: ws.profile.city || "",
      phone: ws.profile.phone || "",
      primaryColor: ws.profile.primaryColor || "#0c2951",
      accentColor: ws.profile.accentColor || "#bb964f",
      theme: (ws.stationery && ws.stationery.theme) || (owner ? "owner_editorial" : "minimal"),
      applyPack: true
    };

    const overlay = document.createElement("div");
    overlay.id = "meddesk-onboarding-overlay";
    overlay.className = "onb-overlay no-print";

    const themeOptions = owner
      ? [
          { id: "owner_editorial", name: "Editorial Oficial (Exclusivo)", desc: "Tu diseño privado original." },
          { id: "minimal", name: "Minimalista Clínico", desc: "Línea superior fina y encabezado limpio." },
          { id: "sidebar", name: "Acento Lateral Moderno", desc: "Franja vertical izquierda elegante." },
          { id: "boxed", name: "Clínico Encuadrado", desc: "Tarjeta superior estilo hospital / centro." },
          { id: "academic", name: "Clásico Académico", desc: "Tipografía serif con filetes dobles." }
        ]
      : [
          { id: "minimal", name: "Minimalista Clínico", desc: "Línea superior fina y encabezado limpio." },
          { id: "sidebar", name: "Acento Lateral Moderno", desc: "Franja vertical izquierda elegante." },
          { id: "boxed", name: "Clínico Encuadrado", desc: "Tarjeta superior estilo hospital / centro." },
          { id: "academic", name: "Clásico Académico", desc: "Tipografía serif con filetes dobles." }
        ];

    function syncStep2InputsToDraft() {
      const n = document.getElementById("onb-doc-name");
      if (!n) return;
      draft.doctorName = n.value.trim();
      draft.specLine1 = document.getElementById("onb-spec1").value.trim();
      draft.specLine2 = document.getElementById("onb-spec2").value.trim();
      draft.license = document.getElementById("onb-license").value.trim();
      draft.city = document.getElementById("onb-city").value.trim();
      draft.phone = document.getElementById("onb-phone").value.trim();
    }

    function draw() {
      const curProf = SPECIALTY_PROFILES[draft.specialtyKey] || SPECIALTY_PROFILES.general;
      const specEntries = Object.entries(SPECIALTY_PROFILES).filter(([, v]) => {
        if (!searchQ) return true;
        return `${v.label} ${v.shortName} ${v.line1}`.toLowerCase().includes(searchQ.toLowerCase());
      });

      const customTplNames = (curProf.customTemplates || []).map((t) => `${t.icon} ${t.shortLabel}`).join(", ") || "Plantillas base completas";

      overlay.innerHTML = `
        <div class="onb-card">
          <div class="onb-top-navy"></div>
          <div class="onb-top-gold"></div>
          <div class="onb-header">
            <div>
              <h3 style="color:#0c2951; font-size:1.18rem; line-height:1.2;">🎯 Configura MedDesk para tu Especialidad</h3>
              <p style="font-size:0.79rem; color:#64748b;">Adaptamos tus plantillas, medicamentos frecuentes, packs, atajos clínicos y códigos CIE-10 en segundos.</p>
            </div>
            <div class="onb-steps">
              <span class="onb-step-pill ${step === 1 ? "active" : step > 1 ? "done" : ""}">1. Especialidad</span>
              <span class="onb-step-pill ${step === 2 ? "active" : step > 2 ? "done" : ""}">2. Perfil</span>
              <span class="onb-step-pill ${step === 3 ? "active" : ""}">3. Papelería</span>
            </div>
          </div>

          <div class="onb-body">
            ${
              step === 1
                ? `
              <div class="form-group" style="margin-bottom:0.75rem;">
                <label for="onb-spec-search">¿Cuál es tu área médica o especialidad?</label>
                <input type="text" id="onb-spec-search" placeholder="Buscar especialidad (ej. Pediatría, Ginecología, Dermatología, General...)" value="${API.escapeHtml(searchQ)}" />
              </div>

              <div class="onb-spec-grid">
                ${specEntries
                  .map(
                    ([k, v]) => `
                  <button type="button" class="onb-spec-btn ${k === draft.specialtyKey ? "active" : ""}" data-onb-spec="${k}">
                    <span class="onb-spec-icon">${v.icon}</span>
                    <div>
                      <strong>${API.escapeHtml(v.shortName)}</strong>
                      <span>${API.escapeHtml(v.line1)}</span>
                    </div>
                  </button>`
                  )
                  .join("")}
              </div>

              <div class="onb-preview-box">
                <strong>${curProf.icon} Qué se configurará para ${API.escapeHtml(curProf.label)}:</strong>
                <div style="margin-top:4px; line-height:1.5;">
                  • <strong>Medicamentos frecuentes:</strong> ${(curProf.meds || []).length} fármacos + ${(curProf.packs || []).length} pack(s) terapéuticos en 1 clic${curProf.hasPediatricCalc ? " + <strong>Calculadora de dosis pediátrica (mg/kg/mL)</strong>" : ""}.<br/>
                  • <strong>Atajos clínicos y CIE-10:</strong> ${(curProf.examSnippets || []).length} bloques de examen físico + ${(curProf.cie10 || []).length} códigos CIE-10 del área + estudios acordes.<br/>
                  • <strong>Plantillas destacadas:</strong> ${API.escapeHtml(customTplNames)} (siempre puedes crear o editar las tuyas).
                </div>
              </div>`
                : step === 2
                ? `
              <div class="form-row cols-2">
                <div class="form-group">
                  <label for="onb-doc-name">Tu Nombre en la Papelería *</label>
                  <input type="text" id="onb-doc-name" value="${API.escapeHtml(draft.doctorName)}" placeholder="Ej. DRA. MARÍA PÉREZ" />
                </div>
                <div class="form-group">
                  <label for="onb-license">Exequátur / Registro Médico (opcional)</label>
                  <input type="text" id="onb-license" value="${API.escapeHtml(draft.license)}" placeholder="Ej. Exeq. 1234-20" />
                </div>
              </div>
              <div class="form-row cols-2">
                <div class="form-group">
                  <label for="onb-spec1">Título de Especialidad (Línea 1)</label>
                  <input type="text" id="onb-spec1" value="${API.escapeHtml(draft.specLine1 || curProf.line1)}" />
                </div>
                <div class="form-group">
                  <label for="onb-spec2">Subespecialidad o Enfoque (Línea 2 — opcional)</label>
                  <input type="text" id="onb-spec2" value="${API.escapeHtml(draft.specLine2 != null ? draft.specLine2 : curProf.line2)}" />
                </div>
              </div>
              <div class="form-row cols-2">
                <div class="form-group">
                  <label for="onb-city">Ciudad de consulta</label>
                  <input type="text" id="onb-city" value="${API.escapeHtml(draft.city)}" placeholder="Ej. Santo Domingo / Santiago" />
                </div>
                <div class="form-group">
                  <label for="onb-phone">Teléfono / WhatsApp del consultorio</label>
                  <input type="text" id="onb-phone" value="${API.escapeHtml(draft.phone)}" placeholder="Ej. 809-000-0000" />
                </div>
              </div>`
                : `
              <label style="font-size:0.82rem; font-weight:700; color:#0c2951; display:block; margin-bottom:0.45rem;">Elige el diseño inicial de tus indicaciones (luego puedes cambiarlo o subir tu propia hoja membretada):</label>
              <div class="onb-theme-grid">
                ${themeOptions
                  .map(
                    (t) => `
                  <button type="button" class="onb-theme-opt ${t.id === draft.theme ? "active" : ""}" data-onb-theme="${t.id}">
                    <strong>${API.escapeHtml(t.name)}</strong>
                    <span>${API.escapeHtml(t.desc)}</span>
                  </button>`
                  )
                  .join("")}
              </div>

              <div class="form-group">
                <label style="font-size:0.8rem;">Paleta de colores:</label>
                <div class="palette-presets">
                  ${(CONFIG.PALETTES || [])
                    .map(
                      (pal, i) => `
                    <button type="button" class="palette-btn" data-onb-pal="${i}" style="${pal.primary === draft.primaryColor ? "border-color:#0c2951;background:#eff5fc;font-weight:700;" : ""}">
                      <span class="swatch" style="background:${pal.primary}"></span>
                      <span class="swatch" style="background:${pal.accent}"></span>
                      <span>${API.escapeHtml(pal.name)}</span>
                    </button>`
                    )
                    .join("")}
                </div>
              </div>

              <div style="background:#ecfdf5; border:1px solid #a7f3d0; border-radius:8px; padding:0.75rem 0.95rem; margin-top:0.75rem;">
                <label class="checkbox-inline" style="color:#065f46; font-weight:600 !important;">
                  <input type="checkbox" id="onb-apply-pack" ${draft.applyPack ? "checked" : ""} />
                  <span>Cargar plantillas recomendadas, medicamentos frecuentes, packs y CIE-10 de <strong>${API.escapeHtml(curProf.shortName)}</strong></span>
                </label>
              </div>`
            }
          </div>

          <div class="onb-footer">
            <div>
              ${
                step > 1
                  ? `<button type="button" id="btn-onb-prev" class="btn btn-sm btn-outline">← Atrás</button>`
                  : !isForcedFirstTime
                  ? `<button type="button" id="btn-onb-cancel" class="btn btn-sm btn-outline">Cerrar</button>`
                  : `<button type="button" id="btn-onb-skip" class="btn btn-sm btn-outline">Omitir por ahora</button>`
              }
            </div>
            <div class="toolbar-inline">
              ${
                step < 3
                  ? `<button type="button" id="btn-onb-next" class="btn btn-primary">Continuar →</button>`
                  : `<button type="button" id="btn-onb-finish" class="btn btn-primary">✅ Configurar mi Consultorio</button>`
              }
            </div>
          </div>
        </div>
      `;

      // Bindings por paso
      if (step === 1) {
        const sInp = document.getElementById("onb-spec-search");
        sInp.addEventListener("input", () => {
          searchQ = sInp.value;
          const pos = sInp.selectionStart;
          draw();
          const inp2 = document.getElementById("onb-spec-search");
          if (inp2) { inp2.focus(); inp2.setSelectionRange(pos, pos); }
        });
        overlay.querySelectorAll("[data-onb-spec]").forEach((b) => {
          b.addEventListener("click", () => {
            draft.specialtyKey = b.dataset.onbSpec;
            const p = SPECIALTY_PROFILES[draft.specialtyKey];
            if (p) {
              draft.specLine1 = p.line1;
              draft.specLine2 = p.line2;
            }
            draw();
          });
        });
      }

      if (step === 3) {
        overlay.querySelectorAll("[data-onb-theme]").forEach((b) => {
          b.addEventListener("click", () => { draft.theme = b.dataset.onbTheme; draw(); });
        });
        overlay.querySelectorAll("[data-onb-pal]").forEach((b) => {
          b.addEventListener("click", () => {
            const pal = CONFIG.PALETTES[Number(b.dataset.onbPal)];
            if (pal) { draft.primaryColor = pal.primary; draft.accentColor = pal.accent; draw(); }
          });
        });
        const chk = document.getElementById("onb-apply-pack");
        if (chk) chk.addEventListener("change", () => { draft.applyPack = chk.checked; });
      }

      const prevBtn = document.getElementById("btn-onb-prev");
      if (prevBtn) prevBtn.addEventListener("click", () => { if (step === 2) syncStep2InputsToDraft(); step--; draw(); });

      const cancelBtn = document.getElementById("btn-onb-cancel");
      if (cancelBtn) cancelBtn.addEventListener("click", () => overlay.remove());

      const skipBtn = document.getElementById("btn-onb-skip");
      if (skipBtn) {
        skipBtn.addEventListener("click", () => {
          ws.onboardingCompleted = true;
          API.saveAndRefresh();
          overlay.remove();
        });
      }

      const nextBtn = document.getElementById("btn-onb-next");
      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          if (step === 1) {
            const p = SPECIALTY_PROFILES[draft.specialtyKey];
            if (p && !draft.specLine1) { draft.specLine1 = p.line1; draft.specLine2 = p.line2; }
          }
          if (step === 2) syncStep2InputsToDraft();
          step++;
          draw();
        });
      }

      const finBtn = document.getElementById("btn-onb-finish");
      if (finBtn) {
        finBtn.addEventListener("click", () => {
          ws.profile.doctorName = draft.doctorName || ws.profile.doctorName;
          ws.profile.specialtyKey = draft.specialtyKey;
          ws.profile.specLine1 = draft.specLine1;
          ws.profile.specLine2 = draft.specLine2;
          ws.profile.license = draft.license;
          ws.profile.city = draft.city;
          ws.profile.phone = draft.phone;
          ws.profile.primaryColor = draft.primaryColor;
          ws.profile.accentColor = draft.accentColor;

          if (!ws.stationery || typeof ws.stationery !== "object") ws.stationery = {};
          ws.stationery.theme = (!owner && draft.theme === "owner_editorial") ? "minimal" : draft.theme;
          ws.stationery.useCustomLetterhead = false;
          ws.onboardingCompleted = true;

          applyFullSpecialtyPack(ws, draft.specialtyKey, {
            updateHeaders: false,
            applyTemplates: draft.applyPack,
            forceHidden: false
          });

          API.saveAndRefresh();
          if (typeof API.loadSettingsForm === "function") {
            const setView = document.getElementById("view-settings");
            if (setView && setView.classList.contains("active")) API.loadSettingsForm();
          }
          overlay.remove();
          API.showToast(`¡Listo! MedDesk quedó adaptado a ${SPECIALTY_PROFILES[draft.specialtyKey].shortName}.`);
        });
      }
    }

    draw();
    document.body.appendChild(overlay);
  }

  // ==================== 7. WIDGETS EN RECETA, DIAGNÓSTICO, DASHBOARD Y PERFIL ====================
  function appendNumberedRxLine(textLine) {
    const area = document.getElementById("doc-body-text");
    if (!area || !textLine) return;
    const existingLines = area.value.trim() ? area.value.trim().split("\n") : [];
    const nextNum = existingLines.filter((l) => /^\d+\./.test(l.trim())).length + 1;
    const clean = textLine.replace(/^\d+\.\s*/, "");
    const formatted = `${nextNum}. ${clean}`;
    area.value = area.value.trim() ? `${area.value.trim()}\n${formatted}` : formatted;
    API.renderDocumentPreview();
  }

  function normalizeDrugKey(name) {
    return String(name || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function resolveBrandLabForMed(ws, medObj, overrideLab) {
    const sData = ensureSpecialtyData(ws);
    if (!sData || !sData.includeLabInRx) return "";
    const manual = String(overrideLab || "").trim();
    if (manual) return manual;
    if (medObj && medObj.brandLab && String(medObj.brandLab).trim()) return String(medObj.brandLab).trim();
    const mapped = sData.medLabs && sData.medLabs[medObj.name];
    return mapped ? String(mapped).trim() : "";
  }

  function injectLabIntoPackLine(ws, rawLine, overrideLab) {
    const sData = ensureSpecialtyData(ws);
    const line = String(rawLine || "").trim();
    if (!line || !sData || !sData.includeLabInRx) return line;
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) return line;

    const head = line.slice(0, colonIdx).trim();
    const rest = line.slice(colonIdx);
    const headNorm = normalizeDrugKey(head);

    // 1. Buscar coincidencia exacta o por principio activo en medLabs guardados por el médico
    let matchedLab = "";
    const entries = Object.entries(sData.medLabs || {}).filter(([, v]) => String(v || "").trim());
    for (let i = 0; i < entries.length; i++) {
      const [medName, labVal] = entries[i];
      const baseDrug = normalizeDrugKey(medName).split(" ")[0];
      if (baseDrug && baseDrug.length >= 4 && headNorm.includes(baseDrug)) {
        matchedLab = String(labVal).trim();
        break;
      }
    }

    // 2. Si no hubo coincidencia en mapa, revisar medicamentos propios con marca/lab
    if (!matchedLab) {
      for (let i = 0; i < (sData.customMeds || []).length; i++) {
        const cm = sData.customMeds[i];
        if (!cm || !cm.brandLab) continue;
        const baseDrug = normalizeDrugKey(cm.name).split(" ")[0];
        if (baseDrug && baseDrug.length >= 4 && headNorm.includes(baseDrug)) {
          matchedLab = String(cm.brandLab).trim();
          break;
        }
      }
    }

    // 3. Si el médico escribió un laboratorio de referencia temporal en el campo rápido
    const manualLab = String(overrideLab || "").trim();
    const finalLab = matchedLab || manualLab;
    if (!finalLab) return line;

    // Evitar duplicar si la línea ya contiene esa marca/laboratorio entre paréntesis
    if (head.toLowerCase().includes(finalLab.toLowerCase())) return line;
    return `${head} (${finalLab})${rest}`;
  }

  function mountManualRxLabInput() {
    const rxBox = document.getElementById("rx-builder-box");
    const addBtn = document.getElementById("btn-add-rx-line");
    const drugInp = document.getElementById("rx-drug-name");
    if (!rxBox || !addBtn || !drugInp) return;

    if (!document.getElementById("rx-drug-lab-wrap")) {
      const wrap = document.createElement("div");
      wrap.id = "rx-drug-lab-wrap";
      wrap.className = "form-group";
      wrap.style.marginBottom = "0.5rem";
      wrap.innerHTML = `<input type="text" id="rx-drug-lab" placeholder="Marca comercial / Laboratorio de referencia (opcional — ej. Arcoxia / Lab. Rowe)" />`;
      drugInp.parentElement.insertAdjacentElement("afterend", wrap);
    }

    // Interceptar clic en "+ Añadir línea a la receta" en fase de captura para anexar (Marca / Lab)
    if (!addBtn.dataset.spLabCapture) {
      addBtn.dataset.spLabCapture = "1";
      addBtn.addEventListener(
        "click",
        () => {
          const dEl = document.getElementById("rx-drug-name");
          const lEl = document.getElementById("rx-drug-lab");
          if (!dEl || !lEl) return;
          const drug = dEl.value.trim();
          const lab = lEl.value.trim();
          if (drug && lab && !drug.includes(`(${lab})`)) {
            dEl.value = `${drug} (${lab})`;
          }
          setTimeout(() => {
            if (document.getElementById("rx-drug-lab")) document.getElementById("rx-drug-lab").value = "";
          }, 0);
        },
        true
      );
    }
  }

  function openMedLabsModal(ws) {
    if (!ws) return;
    const spec = getActiveSpecProfile(ws);
    const sData = ensureSpecialtyData(ws);

    let modal = document.getElementById("modal-sp-med-labs");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-sp-med-labs";
      modal.className = "modal-backdrop hidden";
      document.body.appendChild(modal);
    }

    const specMeds = spec.meds || [];
    const customMeds = sData.customMeds || [];
    const customPacks = sData.customPacks || [];

    modal.innerHTML = `
      <div class="modal-box modal-lg">
        <div class="modal-header">
          <h4>🏷️ Marcas Comerciales, Laboratorios de Referencia y Packs Propios</h4>
          <button type="button" class="icon-btn" id="btn-close-med-labs">&times;</button>
        </div>
        <div class="modal-body">
          <p class="card-subtitle" style="margin-bottom:0.85rem;">
            Asigna una <strong>marca comercial o laboratorio farmacéutico de referencia</strong> a los medicamentos que prefieras. Cuando insertes el fármaco o un pack en la receta, MedDesk lo agregará automáticamente entre paréntesis: <code>Medicamento (Marca / Lab.)</code>.
          </p>

          <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:0.6rem 0.85rem; margin-bottom:0.95rem;">
            <label class="checkbox-inline" style="color:#065f46; font-weight:600 !important;">
              <input type="checkbox" id="sp-ml-toggle" ${sData.includeLabInRx ? "checked" : ""} />
              <span>Incluir automáticamente la marca / laboratorio entre paréntesis al recetar</span>
            </label>
          </div>

          <h5 style="font-size:0.84rem; color:var(--doc-primary); margin-bottom:0.45rem;">${spec.icon} Medicamentos habituales de ${API.escapeHtml(spec.shortName)}</h5>
          <div style="max-height:240px; overflow-y:auto; border:1px solid var(--border-color); border-radius:8px; padding:0.55rem; margin-bottom:1rem;">
            ${specMeds
              .map((m, idx) => {
                const curLab = (sData.medLabs && sData.medLabs[m.name]) || "";
                return `
                  <div style="display:grid; grid-template-columns:1.2fr 1fr; gap:0.5rem; align-items:center; padding:0.3rem 0; border-bottom:1px solid #f1f5f9;">
                    <span style="font-size:0.8rem; font-weight:600; color:#1e293b;">${API.escapeHtml(m.name)}</span>
                    <input type="text" data-sp-map-med="${API.escapeHtml(m.name)}" value="${API.escapeHtml(curLab)}" placeholder="Ej. Arcoxia / Lab. Rowe (opcional)" style="padding:0.35rem 0.55rem; font-size:0.78rem;" />
                  </div>`;
              })
              .join("")}
          </div>

          ${
            customMeds.length
              ? `<h5 style="font-size:0.84rem; color:var(--doc-primary); margin-bottom:0.45rem;">⭐ Tus medicamentos propios (${customMeds.length})</h5>
                 <div style="max-height:160px; overflow-y:auto; border:1px solid var(--border-color); border-radius:8px; padding:0.55rem; margin-bottom:1rem;">
                   ${customMeds
                     .map(
                       (cm, i) => `
                     <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; padding:0.3rem 0; border-bottom:1px solid #f1f5f9; font-size:0.8rem;">
                       <div>
                         <strong>${API.escapeHtml(cm.name)}</strong>${cm.brandLab ? ` <span style="color:var(--doc-accent); font-weight:700;">(${API.escapeHtml(cm.brandLab)})</span>` : ""}
                         <span style="color:var(--text-muted);"> — ${API.escapeHtml(cm.freq || "")} ${API.escapeHtml(cm.days || "")}</span>
                       </div>
                       <button type="button" class="btn btn-xs btn-danger-outline" data-sp-del-cmed="${i}">✕</button>
                     </div>`
                     )
                     .join("")}
                 </div>`
              : ""
          }

          <div style="background:#fffdf9; border:1px solid rgba(187,150,79,0.5); border-radius:8px; padding:0.85rem; margin-bottom:0.85rem;">
            <strong style="font-size:0.82rem; color:var(--doc-primary); display:block; margin-bottom:0.45rem;">⚡ Crear Pack Terapéutico Propio (con marcas/laboratorios si deseas)</strong>
            <div class="form-group" style="margin-bottom:0.45rem;">
              <input type="text" id="sp-new-pack-label" placeholder="Nombre del pack (Ej. Postoperatorio Columna / Gripe Adulto)" />
            </div>
            <div class="form-group" style="margin-bottom:0.45rem;">
              <textarea id="sp-new-pack-items" rows="3" placeholder="1 medicamento o indicación por línea. Ej:&#10;Etoricoxib 90 mg (Arcoxia / Lab. Organon): 1 comp al día por 7 días.&#10;Pregabalina 75 mg (Lab. Rowe): 1 cáp en la noche por 15 días."></textarea>
            </div>
            <button type="button" id="btn-sp-save-new-pack" class="btn btn-xs btn-accent">+ Guardar Pack Propio</button>

            ${
              customPacks.length
                ? `<div style="margin-top:0.6rem; display:flex; flex-wrap:wrap; gap:0.35rem;">
                     ${customPacks
                       .map(
                         (pk, i) => `<span class="dp-perdoc-chip">⚡ ${API.escapeHtml(pk.label)} <button type="button" data-sp-del-cpack="${i}" title="Eliminar pack">×</button></span>`
                       )
                       .join("")}
                   </div>`
                : ""
            }
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="btn-cancel-med-labs">Cancelar</button>
            <button type="button" class="btn btn-primary" id="btn-save-med-labs">💾 Guardar Marcas y Laboratorios</button>
          </div>
        </div>
      </div>
    `;

    const closeIt = () => API.closeModal("modal-sp-med-labs");
    document.getElementById("btn-close-med-labs").addEventListener("click", closeIt);
    document.getElementById("btn-cancel-med-labs").addEventListener("click", closeIt);

    modal.querySelectorAll("[data-sp-del-cmed]").forEach((b) => {
      b.addEventListener("click", () => {
        sData.customMeds.splice(Number(b.dataset.spDelCmed), 1);
        API.saveAndRefresh();
        renderSpecialtyRxPanel(ws);
        openMedLabsModal(ws);
      });
    });

    modal.querySelectorAll("[data-sp-del-cpack]").forEach((b) => {
      b.addEventListener("click", () => {
        sData.customPacks.splice(Number(b.dataset.spDelCpack), 1);
        API.saveAndRefresh();
        renderSpecialtyRxPanel(ws);
        openMedLabsModal(ws);
      });
    });

    document.getElementById("btn-sp-save-new-pack").addEventListener("click", () => {
      const label = document.getElementById("sp-new-pack-label").value.trim();
      const lines = document.getElementById("sp-new-pack-items").value
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      if (!label || !lines.length) {
        API.showToast("Escribe el nombre del pack y al menos una línea de indicación.");
        return;
      }
      sData.customPacks.unshift({ label, items: lines });
      API.saveAndRefresh();
      renderSpecialtyRxPanel(ws);
      openMedLabsModal(ws);
      API.showToast(`Pack "${label}" guardado en tu consultorio.`);
    });

    document.getElementById("btn-save-med-labs").addEventListener("click", () => {
      sData.includeLabInRx = document.getElementById("sp-ml-toggle").checked;
      modal.querySelectorAll("[data-sp-map-med]").forEach((inp) => {
        const medName = inp.dataset.spMapMed;
        const val = inp.value.trim();
        if (val) sData.medLabs[medName] = val;
        else delete sData.medLabs[medName];
      });
      API.saveAndRefresh();
      renderSpecialtyRxPanel(ws);
      closeIt();
      API.showToast("Marcas comerciales y laboratorios de referencia guardados.");
    });

    API.openModal("modal-sp-med-labs");
  }

  function renderSpecialtyRxPanel(ws) {
    const rxBox = document.getElementById("rx-builder-box");
    if (!rxBox || !ws) return;

    mountManualRxLabInput();

    const spec = getActiveSpecProfile(ws);
    const sData = ensureSpecialtyData(ws);
    let panel = document.getElementById("sp-rx-specialty-panel");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "sp-rx-specialty-panel";
      panel.className = "sp-rx-panel";
      rxBox.appendChild(panel);
    }

    const allMeds = [...(sData.customMeds || []), ...(spec.meds || [])];
    const allPacks = [...(sData.customPacks || []), ...(spec.packs || [])];

    panel.innerHTML = `
      <div class="sp-rx-title">
        <span>${spec.icon} Frecuentes en ${API.escapeHtml(spec.shortName)}</span>
        <div class="toolbar-inline" style="gap:0.25rem;">
          <button type="button" id="btn-sp-med-labs" class="btn btn-xs btn-outline" style="padding:1px 7px;font-size:0.7rem;" title="Configurar marca comercial / laboratorio de referencia y packs propios">🏷️ Laboratorios / Packs</button>
          <button type="button" id="btn-sp-add-med" class="btn btn-xs btn-outline" style="padding:1px 7px;font-size:0.7rem;">+ Guardar mío</button>
        </div>
      </div>
      <div class="sp-chip-list">
        ${allMeds
          .map((m, i) => {
            const labTag = resolveBrandLabForMed(ws, m, "");
            const tip = `${labTag ? `[${labTag}] ` : ""}${m.freq || ""}${m.days ? " — " + m.days : ""}`;
            return `<button type="button" class="sp-med-chip" data-sp-med-idx="${i}" title="${API.escapeHtml(tip)}">+ ${API.escapeHtml(m.name)}${labTag ? ` <span style="opacity:0.78;">(${API.escapeHtml(labTag)})</span>` : ""}</button>`;
          })
          .join("")}
      </div>
      ${
        allPacks.length
          ? `<div style="font-size:0.72rem; font-weight:700; color:var(--text-muted); margin-bottom:0.3rem;">⚡ Packs terapéuticos (1 clic — aplican tus marcas/laboratorios si están configurados):</div>
             <div class="sp-chip-list">
               ${allPacks.map((pk, idx) => `<button type="button" class="sp-pack-chip" data-sp-pack-idx="${idx}">⚡ ${API.escapeHtml(pk.label)}</button>`).join("")}
             </div>`
          : ""
      }
      ${
        spec.hasPediatricCalc
          ? `<div class="sp-ped-calc">
               <strong style="color:#065f46; display:block; margin-bottom:0.4rem;">🧮 Calculadora Rápida de Dosis Pediátrica (mg/kg/día → mL)</strong>
               <div class="form-row cols-2" style="gap:0.4rem; margin-bottom:0.4rem;">
                 <input type="text" id="sp-ped-drug" placeholder="Fármaco (ej. Amoxicilina)" style="padding:0.35rem 0.5rem;font-size:0.76rem;" />
                 <input type="number" step="0.1" id="sp-ped-kg" placeholder="Peso (kg)" style="padding:0.35rem 0.5rem;font-size:0.76rem;" />
               </div>
               <div class="form-row cols-3" style="gap:0.4rem; margin-bottom:0.45rem;">
                 <input type="number" step="0.5" id="sp-ped-mgkg" placeholder="mg/kg/día" value="50" style="padding:0.35rem 0.5rem;font-size:0.76rem;" />
                 <input type="number" step="1" id="sp-ped-conc" placeholder="mg por 5 mL" value="250" style="padding:0.35rem 0.5rem;font-size:0.76rem;" />
                 <select id="sp-ped-doses" style="padding:0.35rem 0.4rem;font-size:0.76rem;">
                   <option value="2">c/12h (2/d)</option>
                   <option value="3" selected>c/8h (3/d)</option>
                   <option value="4">c/6h (4/d)</option>
                 </select>
               </div>
               <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
                 <span id="sp-ped-result" style="font-weight:700; color:#065f46;">Ingresa peso para calcular mL</span>
                 <button type="button" id="btn-sp-ped-insert" class="btn btn-xs btn-primary">+ Insertar en receta</button>
               </div>
             </div>`
          : ""
      }
    `;

    const labBtn = document.getElementById("btn-sp-med-labs");
    if (labBtn) labBtn.addEventListener("click", () => openMedLabsModal(ws));

    panel.querySelectorAll("[data-sp-med-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const m = allMeds[Number(btn.dataset.spMedIdx)];
        if (!m) return;
        const quickLab = (document.getElementById("rx-drug-lab") && document.getElementById("rx-drug-lab").value.trim()) || "";
        const finalLab = resolveBrandLabForMed(ws, m, quickLab);
        const medTitle = finalLab ? `${m.name} (${finalLab})` : m.name;
        const details = [m.freq, m.days].filter(Boolean).join(" — ");
        appendNumberedRxLine(details ? `${medTitle}: ${details}.` : `${medTitle}.`);
      });
    });

    panel.querySelectorAll("[data-sp-pack-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pk = allPacks[Number(btn.dataset.spPackIdx)];
        if (!pk || !Array.isArray(pk.items)) return;
        const quickLab = (document.getElementById("rx-drug-lab") && document.getElementById("rx-drug-lab").value.trim()) || "";
        pk.items.forEach((line) => appendNumberedRxLine(injectLabIntoPackLine(ws, line, quickLab)));
        API.showToast(`Pack "${pk.label}" insertado en la receta.`);
      });
    });

    const addMedBtn = document.getElementById("btn-sp-add-med");
    if (addMedBtn) {
      addMedBtn.addEventListener("click", () => {
        const name = (document.getElementById("rx-drug-name") && document.getElementById("rx-drug-name").value.trim()) || prompt("Nombre y presentación del medicamento:");
        if (!name) return;
        const brandLab = (document.getElementById("rx-drug-lab") && document.getElementById("rx-drug-lab").value.trim()) || prompt("Marca comercial / Laboratorio de referencia (opcional, dejar vacío si no aplica):") || "";
        const freq = (document.getElementById("rx-drug-freq") && document.getElementById("rx-drug-freq").value.trim()) || prompt("Frecuencia habitual (ej. 1 comp c/12h):") || "";
        const days = (document.getElementById("rx-drug-days") && document.getElementById("rx-drug-days").value.trim()) || prompt("Duración habitual (ej. por 7 días):") || "";
        sData.customMeds.unshift({ name, brandLab, freq, days });
        API.saveAndRefresh();
        renderSpecialtyRxPanel(ws);
        API.showToast(`"${name}"${brandLab ? ` (${brandLab})` : ""} guardado en tus medicamentos rápidos.`);
      });
    }

    // Calculadora Pediátrica
    if (spec.hasPediatricCalc) {
      const calcPed = () => {
        const kg = parseFloat(document.getElementById("sp-ped-kg").value);
        const mgkg = parseFloat(document.getElementById("sp-ped-mgkg").value);
        const conc = parseFloat(document.getElementById("sp-ped-conc").value);
        const doses = parseInt(document.getElementById("sp-ped-doses").value, 10) || 3;
        const outEl = document.getElementById("sp-ped-result");
        if (!(kg > 0 && mgkg > 0 && conc > 0)) {
          outEl.textContent = "Ingresa peso para calcular mL";
          return null;
        }
        const totalMgDay = kg * mgkg;
        const mgPerDose = totalMgDay / doses;
        const mlPerDose = (mgPerDose * 5) / conc;
        const hrs = Math.round(24 / doses);
        outEl.textContent = `≈ ${mlPerDose.toFixed(1)} mL cada ${hrs}h (${Math.round(mgPerDose)} mg/toma)`;
        return { mlPerDose: mlPerDose.toFixed(1), hrs, conc };
      };
      ["sp-ped-kg", "sp-ped-mgkg", "sp-ped-conc", "sp-ped-doses"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", calcPed);
      });
      const insBtn = document.getElementById("btn-sp-ped-insert");
      if (insBtn) {
        insBtn.addEventListener("click", () => {
          const res = calcPed();
          if (!res) { API.showToast("Ingresa el peso del niño en kg para calcular."); return; }
          const drug = document.getElementById("sp-ped-drug").value.trim() || "Suspensión pediátrica";
          const quickLab = (document.getElementById("rx-drug-lab") && document.getElementById("rx-drug-lab").value.trim()) || "";
          const drugWithLab = quickLab ? `${drug} (${quickLab})` : drug;
          appendNumberedRxLine(`${drugWithLab} (${res.conc} mg/5 mL): administrar ${res.mlPerDose} mL vía oral cada ${res.hrs} horas.`);
        });
      }
    }
  }

  function renderSpecialtyCie10Bars(ws) {
    if (!ws) return;
    const spec = getActiveSpecProfile(ws);
    const list = spec.cie10 || [];

    // 1. En editor de Historia / Evolución
    const recDx = document.getElementById("rec-diagnosis");
    if (recDx && recDx.parentElement) {
      let bar = document.getElementById("sp-rec-cie-bar");
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "sp-rec-cie-bar";
        bar.className = "sp-cie-bar";
        recDx.parentElement.insertBefore(bar, recDx);
      }
      bar.innerHTML = list
        .map((c, idx) => `<button type="button" class="sp-cie-chip" data-rec-cie="${idx}" title="${API.escapeHtml(c.desc)}">${API.escapeHtml(c.code)} • ${API.escapeHtml(c.desc.slice(0, 26))}${c.desc.length > 26 ? "…" : ""}</button>`)
        .join("");
      bar.querySelectorAll("[data-rec-cie]").forEach((b) => {
        b.addEventListener("click", () => {
          const item = list[Number(b.dataset.recCie)];
          if (!item) return;
          const txt = `${item.code} — ${item.desc}`;
          recDx.value = recDx.value.trim() ? `${recDx.value.trim()}\n${txt}` : txt;
          recDx.focus();
        });
      });
    }

    // 2. En Plantillas e Indicaciones
    const docDx = document.getElementById("doc-diagnosis");
    if (docDx && docDx.parentElement) {
      let dBar = document.getElementById("sp-doc-cie-bar");
      if (!dBar) {
        dBar = document.createElement("div");
        dBar.id = "sp-doc-cie-bar";
        dBar.className = "sp-cie-bar";
        docDx.parentElement.appendChild(dBar);
      }
      dBar.innerHTML = list.slice(0, 5)
        .map((c, idx) => `<button type="button" class="sp-cie-chip" data-doc-cie="${idx}" title="${API.escapeHtml(c.desc)}">${API.escapeHtml(c.code)}</button>`)
        .join("");
      dBar.querySelectorAll("[data-doc-cie]").forEach((b) => {
        b.addEventListener("click", () => {
          const item = list[Number(b.dataset.docCie)];
          if (!item) return;
          docDx.value = `${item.desc} (${item.code})`;
          API.renderDocumentPreview();
        });
      });
    }
  }

  function renderDashboardSpecialtyPill(ws) {
    const banner = document.querySelector(".welcome-banner");
    if (!banner || !ws) return;
    const spec = getActiveSpecProfile(ws);

    let btn = document.getElementById("btn-dash-specialty-wizard");
    if (!btn) {
      const rightCol = document.getElementById("btn-dash-new-appt");
      const wrap = document.createElement("div");
      wrap.className = "toolbar-inline";
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-dash-specialty-wizard";
      btn.className = "sp-dash-spec-btn";
      btn.addEventListener("click", () => openOnboardingWizard(API.getWorkspace(), false));
      if (rightCol && rightCol.parentElement === banner) {
        banner.insertBefore(wrap, rightCol);
        wrap.appendChild(btn);
        wrap.appendChild(rightCol);
      } else {
        banner.appendChild(btn);
      }
    }
    btn.textContent = `${spec.icon} ${spec.shortName} • Cambiar`;
  }

  function mountSettingsSpecialtyTools(ws) {
    const specSel = document.getElementById("set-specialty-key");
    if (!specSel || !ws) return;

    // Asegurar que el desplegable tenga todas las 19 especialidades
    if (specSel.options.length < Object.keys(CONFIG.SPECIALTIES).length) {
      const currentVal = ws.profile.specialtyKey || "general";
      specSel.innerHTML = "";
      Object.entries(CONFIG.SPECIALTIES).forEach(([key, val]) => {
        const opt = document.createElement("option");
        opt.value = key;
        opt.textContent = val.label;
        specSel.appendChild(opt);
      });
      specSel.value = SPECIALTY_PROFILES[currentVal] ? currentVal : "general";
    }

    let box = document.getElementById("sp-settings-pack-bar");
    if (!box) {
      box = document.createElement("div");
      box.id = "sp-settings-pack-bar";
      box.className = "toolbar-inline";
      box.style.marginTop = "0.45rem";
      box.innerHTML = `
        <button type="button" id="btn-sp-apply-pack-now" class="btn btn-xs btn-accent">✨ Aplicar Plantillas, Medicamentos y Atajos de esta Especialidad</button>
        <button type="button" id="btn-sp-open-wizard" class="btn btn-xs btn-outline">🎯 Abrir Asistente Guiado</button>
      `;
      specSel.parentElement.appendChild(box);

      document.getElementById("btn-sp-apply-pack-now").addEventListener("click", () => {
        const curWs = API.getWorkspace();
        const chosen = document.getElementById("set-specialty-key").value;
        const prof = SPECIALTY_PROFILES[chosen];
        if (!curWs || !prof) return;
        const updHdr = confirm(`¿Aplicar el paquete clínico completo de "${prof.label}" (medicamentos frecuentes, packs, atajos de indicaciones, CIE-10 y plantillas recomendadas)?\n\n(Tus pacientes y las plantillas creadas por ti no se borran).`);
        if (!updHdr) return;
        document.getElementById("set-spec-line1").value = prof.line1;
        document.getElementById("set-spec-line2").value = prof.line2;
        applyFullSpecialtyPack(curWs, chosen, { updateHeaders: true, applyTemplates: true, forceHidden: false });
        API.saveAndRefresh();
        API.showToast(`Paquete de ${prof.shortName} aplicado y sincronizado.`);
      });

      document.getElementById("btn-sp-open-wizard").addEventListener("click", () => {
        openOnboardingWizard(API.getWorkspace(), false);
      });
    }
  }

  function refreshSpecialtyWidgets(ws) {
    applySpecialtySnippetsToTemplates(ws);
    renderSpecialtyRxPanel(ws);
    renderSpecialtyCie10Bars(ws);
    renderDashboardSpecialtyPill(ws);
    mountSettingsSpecialtyTools(ws);
  }

  // ==================== 8. ARRANCADO ====================
  API.onAppLaunch(function (ws) {
    registerAllSpecialtiesInConfig();
    injectOnboardingStyles();
    hookDesignerRefresh();
    ensureSpecialtyData(ws);
    refreshSpecialtyWidgets(ws);

    // Mostrar el Asistente de Bienvenida automáticamente SOLO a médicos nuevos (no propietario, con Google Drive, sin pacientes previos y sin onboarding completado)
    const isNewDoctor =
      !isVerifiedOwner(ws) &&
      Drive.hasSession() &&
      !ws.onboardingCompleted &&
      (!ws.patients || ws.patients.length === 0);

    if (isNewDoctor) {
      setTimeout(() => openOnboardingWizard(ws, true), 450);
    }

    // Re-sincronizar widgets al guardar el formulario de perfil
    const settingsForm = document.getElementById("settings-form");
    if (settingsForm && !settingsForm.dataset.spHooked) {
      settingsForm.dataset.spHooked = "1";
      settingsForm.addEventListener("submit", () => {
        setTimeout(() => refreshSpecialtyWidgets(API.getWorkspace()), 40);
      });
    }

    const settingsNav = document.querySelector('.nav-item[data-view="settings"]');
    if (settingsNav && !settingsNav.dataset.spHooked) {
      settingsNav.dataset.spHooked = "1";
      settingsNav.addEventListener("click", () => {
        setTimeout(() => mountSettingsSpecialtyTools(API.getWorkspace()), 30);
      });
    }
  });

  window.MedDeskApp.SpecialtyEngine = {
    PROFILES: SPECIALTY_PROFILES,
    openOnboardingWizard,
    applyFullSpecialtyPack,
    refreshSpecialtyWidgets
  };

  if (document.readyState !== "loading") injectOnboardingStyles();
  else document.addEventListener("DOMContentLoaded", injectOnboardingStyles);
})();
