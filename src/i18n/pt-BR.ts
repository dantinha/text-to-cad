/**
 * Dicionário centralizado de textos da interface em Português (PT-BR).
 * Preparado para futura expansão multilíngue (seção 0 do plano v1.1) e redesign v2 Braun.
 */
export const PT_BR = {
  app: {
    title: 'Text-to-CAD',
    statusBadge: 'v1 · Braun Studio',
    subtitle: 'Modelagem CSG paramétrica, biblioteca open-source (0 tokens) e Gemini IA',
    skipToMain: 'Ir para o conteúdo principal',
  },
  nav: {
    mainAriaLabel: 'Navegação principal',
    modelar: 'Modelar',
    biblioteca: 'Biblioteca',
    visualizacao: 'Estúdio 3D',
    codigo: 'Código & STL',
    editor: 'Modelar',
    lab: 'Lab (/lab)',
    undo: 'Desfazer',
    redo: 'Refazer',
    undoShortcutLabel: 'Desfazer alteração no modelo (Ctrl+Z)',
    redoShortcutLabel: 'Refazer alteração no modelo (Ctrl+Shift+Z)',
  },
  mobileTabs: {
    ariaLabel: 'Navegação inferior',
    create: 'Modelar',
    library: 'Biblioteca',
    view: 'Estúdio 3D',
    inspect: 'Código & STL',
  },
  ai: {
    sectionTitle: 'Prompt IA (Gemini)',
    shortcutHint: 'Ctrl+Enter',
    placeholder: 'Descreva a peça em mm (ex.: suporte em L 80x40 mm com 2 furos M5)',
    generate: 'Gerar modelo',
    cancel: 'Cancelar',
    byokToggle: 'Chave própria (BYOK)',
    byokActive: 'ativa',
    byokLabel: 'Chave API Gemini',
    byokClear: 'Limpar',
    byokClearAria: 'Limpar chave API Gemini',
    byokPrivacyNote:
      'Guardada apenas nesta aba (sessionStorage); nunca gravada em disco nem enviada em logs.',
    loadingMessage: 'Gerando e validando geometria via Gemini...',
    successMessage: 'Modelo gerado pela IA e validado.',
    cancelledMessage: 'Geração cancelada.',
    errorTip: 'Simplifique o prompt ou escolha uma peça pronta na Biblioteca (0 tokens).',
  },
  presets: {
    sectionTitle: 'Peças Rápidas',
    paramsTitle: 'Parâmetros',
    resetDefault: 'Padrão',
    resetDefaultAria: 'Restaurar parâmetros padrão',
    aiActiveHint:
      'Modelo gerado pela IA em exibição. Escolha uma peça na Biblioteca ou no histórico para voltar aos sliders.',
  },
  library: {
    title: 'Biblioteca Open-Source',
    subtitle:
      'Peças paramétricas prontas e repositórios OpenSCAD do GitHub — renderização local sem consumir tokens da API Gemini.',
    zeroTokensBadge: '0 tokens IA',
    searchPlaceholder: 'Buscar peças (ex.: flange, engrenagem, NEMA 17, caixa, bucha)...',
    searchLabel: 'Buscar na biblioteca de peças 3D',
    allCategories: 'Todas',
    openAndCustomize: 'Abrir e Parametrizar',
    openInStudio: 'Ver no Estúdio 3D',
    emptySearch: 'Nenhuma peça encontrada para esse filtro. Tente outro termo ou limpe a busca.',
    githubSectionTitle: 'Repositórios Open-Source no GitHub (OpenSCAD)',
    githubSectionSubtitle:
      'Explore bibliotecas CAD da comunidade sob licença aberta e consulte novos repositórios ao vivo no GitHub sem gastar tokens de IA.',
    githubSearchPlaceholder: 'Pesquisar repositórios OpenSCAD no GitHub (ex.: gears, enclosure)...',
    githubSearchBtn: 'Buscar no GitHub',
    githubLoading: 'Consultando repositórios públicos no GitHub...',
    githubOfflineFallback:
      'Exibindo seleção curada open-source (API do GitHub indisponível ou limite de taxa atingido).',
    openRepo: 'Abrir no GitHub',
  },
  studio: {
    title: 'Estúdio 3D',
    expandCta: 'Expandir Estúdio 3D',
    openCodeCta: 'Código & .STL',
    openLibraryCta: 'Biblioteca (0 tok)',
    quickDownloadStl: 'Baixar .STL',
    paramsDrawerToggle: 'Ajustar parâmetros',
    plaWeightLabel: 'Peso est. PLA',
    infillLabel: 'Preenchimento',
  },
  history: {
    title: 'Histórico recente',
    clear: 'Limpar',
    clearAria: 'Limpar histórico local de modelos',
    empty: 'Nenhum modelo salvo ainda. Gere via IA ou abra uma peça da Biblioteca.',
    badgeAi: 'IA',
    badgePreset: 'Biblioteca',
    restorePrefix: 'Restaurar modelo',
  },
  inspector: {
    pageTitle: 'Código & Exportação STL',
    pageSubtitle:
      'Inspecione o código OpenSCAD determinístico, a árvore CSG (IR JSON) e exporte a malha pronta para fatiadores 3D.',
    exportTitle: 'Exportar Modelo',
    downloadStl: 'Baixar .STL Binário',
    downloadStlAria: 'Baixar modelo em formato STL binário',
    copy: 'Copiar',
    copied: 'Copiado',
    tabsAriaLabel: 'Formato de inspeção',
    tabScad: 'OpenSCAD (.scad)',
    tabIr: 'IR (JSON)',
    summaryTitle: 'Resumo Técnico',
    sourceAi: 'Gerado por IA (Gemini)',
    sourceLibrary: 'Biblioteca Paramétrica (0 tokens)',
  },
} as const;

export type PtBrDictionary = typeof PT_BR;
