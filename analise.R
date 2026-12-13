library(tidyverse)
library(readxl)
library(sf)
library(geobr)
library(rmapshaper)
library(geojsonsf)

raw_data_pre <- readxl::read_excel("quadro_estatais_2026.xlsx", sheet = "Dados 2025") 

raw_data_pre2 <- raw_data_pre %>% filter(!is.na(UF)) %>%
  mutate(Setor = str_squish(Setor)) %>%
  distinct() %>%
  mutate(Rentabilidade = ifelse(is.na(Rentabilidade), 0, Rentabilidade))

duplicados_nomes <- raw_data_pre2 %>% count(Estatal) %>% filter(n > 1) %>% pull(Estatal)

registros_duplicados <- raw_data_pre2 %>% filter(Estatal %in% duplicados_nomes)


# séries históricas -------------------------------------------------------

lista_anos <- 2020:2025

le_dados_da_planilha_do_ano <- function(ano) {
  
  nome_planilha <- "Todos"
  
  if (ano == 2025) nome_planilha <- "Dados 2025"

  data <- readxl::read_excel(paste0("./dados/quadro_estatais_", ano + 1, ".xlsx"), sheet = nome_planilha) %>%
    filter(!is.na(UF)) %>%
    mutate(Setor = str_squish(Setor)) %>%
    distinct() %>%    
    mutate(ano = ano) %>%
    select(Estatal, ano, Setor, UF, 
           `Número de Empregados (incluindo temporários e terceirizados)`,
           `Receita Líquida Operacional`,
           `Despesa com Pessoal, incluindo temporários e terceirizados (por competência)`,
           `Despesa Total (por competência)`,
           `Lucro / Prejuízo Líquido do Exercício`,
           `Investimento (por competência)`,
           `Patrimônio Líquido`
           ) %>%
    mutate(
      across(
        c(
          `Número de Empregados (incluindo temporários e terceirizados)`,
          `Receita Líquida Operacional`,
          `Despesa com Pessoal, incluindo temporários e terceirizados (por competência)`,
          `Despesa Total (por competência)`,
          `Lucro / Prejuízo Líquido do Exercício`,
          `Investimento (por competência)`,
          `Patrimônio Líquido`
        ),
        ~ as.numeric(str_replace(.x, ",", "."))
      )
    )     
  
  return(data)  
  
}

lista_planilhas <- purrr::map(lista_anos, le_dados_da_planilha_do_ano)

raw_data_todos <- bind_rows(lista_planilhas)

dados_historicos_uf_setor <- raw_data_todos %>%
  group_by(ano, UF, Setor) %>%
  summarize(
    lucro_preju = sum(`Lucro / Prejuízo Líquido do Exercício`, na.rm = T),
    pl = sum(`Patrimônio Líquido`, na.rm = T),
    investimento = sum(`Investimento (por competência)`, na.rm = T),
    n = n()
  ) %>%
  ungroup()

dados_historicos_uf <- dados_historicos_uf_setor %>%
  group_by(ano, UF) %>%
  summarize(
    lucro_preju = sum(lucro_preju),
    pl = sum(pl),
    investimento = sum(investimento),
    n = sum(n)
  ) %>%
  ungroup() %>%
  mutate(Setor = "Todos")

dados_historicos_setor <- dados_historicos_uf_setor %>%
  group_by(ano, Setor) %>%
  summarize(
    lucro_preju = sum(lucro_preju),
    pl = sum(pl),
    investimento = sum(investimento),
    n = sum(n)
  ) %>%
  ungroup() %>%
  mutate(UF = "Todas")

dados_historico_todos_setores_todas_ufs <- dados_historicos_uf_setor %>%
  group_by(ano) %>%
  summarize(
    lucro_preju = sum(lucro_preju),
    pl = sum(pl),
    investimento = sum(investimento),
    n = sum(n)
  ) %>%
  ungroup() %>%
  mutate(UF = "Todas", Setor = "Todos")

dados_historicos <- bind_rows(
  dados_historicos_uf_setor,
  dados_historicos_uf,
  dados_historicos_setor,
  dados_historico_todos_setores_todas_ufs
)  

# quantidades por uf, setor e dep -----------------------------------------

ranking_uf <- raw_data_pre2 %>%
  count(UF) %>%
  arrange(desc(n)) %>%
  rename(n_uf = n)

ranking_setores <- raw_data_pre2 %>%
  count(Setor) %>%
  arrange(desc(n)) %>%
  rename(n_setor = n)

data_com_posicoes_dep <- raw_data_pre2 %>%
  left_join(ranking_uf) %>%
  left_join(ranking_setores) %>%
  arrange(desc(n_uf), Dependência) %>%
  group_by(UF) %>%
  mutate(pos_uf_dep = row_number()) %>%
  ungroup() %>%
  arrange(desc(n_setor), Dependência) %>%
  group_by(Setor) %>%
  mutate(pos_setor_dep = row_number())

ggplot(data_com_posicoes_dep) + geom_rect(aes(y = UF, x = pos_uf_dep, fill = Dependência), width = 0.8, height = 0.8)
ggplot(data_com_posicoes_dep) + geom_rect(aes(y = Setor, x = pos_setor_dep, fill = Dependência), width = 0.8, height = 0.8)

# quantidades por uf, setor e pgto Plr ------------------------------------

data_com_posicoes_plr <- raw_data_pre2 %>%
  left_join(ranking_uf) %>%
  left_join(ranking_setores) %>%
  rename(PLR = `Foi Distribuído PLR ou RVA no exercício`) %>%
  arrange(desc(n_uf), PLR) %>%
  group_by(UF) %>%
  mutate(pos_uf_plr = row_number()) %>%
  ungroup() %>%
  arrange(desc(n_setor), PLR) %>%
  group_by(Setor) %>%
  mutate(pos_setor_plr = row_number())

ggplot(data_com_posicoes_plr) + geom_rect(aes(y = UF, x = pos_uf_plr, fill = PLR), width = 0.8, height = 0.8)
ggplot(data_com_posicoes_plr) + geom_rect(aes(y = Setor, x = pos_setor_plr, fill = PLR), width = 0.8, height = 0.8)

# quantidades com posicoes, plr e dep -------------------------------------

data_com_posicoes_plr_sintese <- data_com_posicoes_plr %>%
  ungroup() %>%
  select(Estatal, pos_uf_plr, pos_setor_plr)

data_com_posicoes <- data_com_posicoes_dep %>%
  left_join(data_com_posicoes_plr_sintese)

data_com_posicoes %>% count(Estatal) %>% filter(n > 1)


# quantidades gerais para labels ------------------------------------------

qde_dep_por_uf <- raw_data_pre2 %>%
  count(UF, Dependência) %>%
  pivot_wider(names_from = `Dependência`, values_from = n, values_fill = 0)

qde_plr_por_uf <- raw_data_pre2 %>%
  count(UF, `Foi Distribuído PLR ou RVA no exercício`) %>%
  rename(PLR = `Foi Distribuído PLR ou RVA no exercício`) %>%
  pivot_wider(names_from = PLR, values_from = n, values_fill = 0)

qde_por_uf <- ranking_uf %>%
  left_join(qde_plr_por_uf) %>% 
  left_join(qde_dep_por_uf)

qde_dep_por_setor <- raw_data_pre2 %>%
  count(Setor, Dependência) %>%
  pivot_wider(names_from = `Dependência`, values_from = n, values_fill = 0)

qde_plr_por_setor <- raw_data_pre2 %>%
  count(Setor, `Foi Distribuído PLR ou RVA no exercício`) %>%
  rename(PLR = `Foi Distribuído PLR ou RVA no exercício`) %>%
  pivot_wider(names_from = PLR, values_from = n, values_fill = 0)

qde_por_setor <- ranking_setores %>%
  left_join(qde_plr_por_setor) %>% 
  left_join(qde_dep_por_setor)


# mapa --------------------------------------------------------------------

mapa_ufs <- geobr::read_state(year = 2025)

mapa_ufs_simp <- rmapshaper::ms_simplify(mapa_ufs) %>% # O MAPSHAPER inverte a orientação dos rings!!! Aí o D3 vai desenhar o polígono corretamente, mas a dimensão calculada pelo browser vai ser a do mundo inteiro.
  sf::st_reverse()
  
ggplot() +
  #geom_sf(data = mapa_ufs, color = "red", fill = "transparent") +
  geom_sf(data = mapa_ufs_simp, color = "blue", fill = "transparent")

mapa_ufs_simp_digitos <- mapa_ufs_simp %>%
  geojsonsf::sf_geojson(digits = 6) %>%
  geojsonsf::geojson_sf()


# qdes-empresas-lucro-prejuizo --------------------------------------------

dados_lucro_preju <- raw_data_pre2 %>%
  mutate(
    lucro_preju = ifelse(`Lucro / Prejuízo Líquido do Exercício` > 0, "lucro", "prejuízo"),
    Setor = str_squish(Setor)
    ) %>%
  count(
    UF,Setor, Dependência, lucro_preju
  )

dados_lucro_preju_total_UF <- dados_lucro_preju %>%
  group_by(UF, Dependência, lucro_preju) %>%
  summarise(n = sum(n)) %>%
  ungroup() %>%
  mutate(Setor = "Todos")

dados_lucro_preju_total_Setor <- dados_lucro_preju %>%
  group_by(Setor, Dependência, lucro_preju) %>%
  summarise(n = sum(n)) %>%
  ungroup() %>%
  mutate(UF = "Todas")

dados_lucro_preju_total <- dados_lucro_preju %>%
  group_by(Dependência, lucro_preju) %>%
  summarise(n = sum(n)) %>%
  ungroup() %>%
  mutate(
    UF = "Todas",
    Setor = "Todos"
  )

lucro_preju <- bind_rows(
  dados_lucro_preju,
  dados_lucro_preju_total_UF,
  dados_lucro_preju_total_Setor,
  dados_lucro_preju_total
) %>%
  pivot_wider(names_from = `Dependência`, values_from = n, values_fill = 0) %>%
  mutate(TOTAL = DEPENDENTE + `NÃO DEPENDENTE`) %>%
  pivot_longer(cols = c("DEPENDENTE", "NÃO DEPENDENTE", "TOTAL"), names_to = "Dependencia") %>%
  pivot_wider(names_from = lucro_preju, values_from = value, values_fill = 0) %>%
  mutate(
    lucro_pct = lucro / (lucro + prejuízo),
    preju_pct = prejuízo / (lucro + prejuízo),
    lucro_h0 = 0,
    preju_h0 = lucro_pct
  ) %>%
  rename(
    lucro_qde = lucro,
    preju_qde = prejuízo
  ) %>%
  pivot_longer(cols = c(lucro_qde, lucro_h0, lucro_pct, preju_qde, preju_h0, preju_pct), 
               names_to = c("tipo", ".value"),
               names_sep = "_"
               )



# coroplético -------------------------------------------------------------

choropleth_summaries_por_setor <- raw_data_pre2 %>%
  mutate(
    across(
      c(
        `Receita Líquida Operacional`,
        `Despesa com Pessoal, incluindo temporários e terceirizados (por competência)`,
        `Despesa Total (por competência)`,
        `Lucro / Prejuízo Líquido do Exercício`,
        `Investimento (por competência)`,
        `Patrimônio Líquido`
        ),
      ~ as.numeric(str_replace(.x, ",", "."))
    )
  ) %>%
  group_by(UF, Setor) %>%
  summarize(
    qde = n(),
    receita = sum(`Receita Líquida Operacional`),
    desp_pessoal = sum(`Despesa com Pessoal, incluindo temporários e terceirizados (por competência)`) / sum(`Despesa Total (por competência)`),
    lucro_prejuizo = sum(`Lucro / Prejuízo Líquido do Exercício`),
    invest = sum(`Investimento (por competência)`),
    pl = sum(`Patrimônio Líquido`)
  ) %>%
  ungroup()

choropleth_summaries_todos_setores <- raw_data_pre2 %>%
  mutate(
    across(
      c(
        `Receita Líquida Operacional`,
        `Despesa com Pessoal, incluindo temporários e terceirizados (por competência)`,
        `Despesa Total (por competência)`,
        `Lucro / Prejuízo Líquido do Exercício`,
        `Investimento (por competência)`,
        `Patrimônio Líquido`
      ),
      ~ as.numeric(str_replace(.x, ",", "."))
    )
  ) %>%
  group_by(UF) %>%
  summarize(
    qde = n(),
    receita = sum(`Receita Líquida Operacional`),
    desp_pessoal = sum(`Despesa com Pessoal, incluindo temporários e terceirizados (por competência)`) / sum(`Despesa Total (por competência)`),
    lucro_prejuizo = sum(`Lucro / Prejuízo Líquido do Exercício`),
    invest = sum(`Investimento (por competência)`),
    pl = sum(`Patrimônio Líquido`)
  ) %>%
  ungroup() %>%
  mutate(Setor = "TODOS OS SETORES")

choropleth_summaries <- bind_rows(
  choropleth_summaries_por_setor,
  choropleth_summaries_todos_setores
)  

ggplot(choropleth_summaries, aes(qde)) + geom_histogram(bins = 4)
ggplot(choropleth_summaries, aes(receita)) + geom_histogram(bins = 20)
ggplot(choropleth_summaries, aes(desp_pessoal)) + geom_histogram(bins = 5)
ggplot(choropleth_summaries, aes(lucro_prejuizo)) + geom_histogram(bins = 40)
ggplot(choropleth_summaries, aes(pl)) + geom_histogram(bins = 5)

ggplot(choropleth_summaries, aes(x = reorder(UF, qde), y = qde)) + geom_col()
ggplot(choropleth_summaries, aes(x = reorder(UF, receita), y = receita)) + geom_col()
ggplot(choropleth_summaries, aes(x = reorder(UF, desp_pessoal), y = desp_pessoal)) + geom_col()
ggplot(choropleth_summaries, aes(x = reorder(UF, lucro_prejuizo), y = lucro_prejuizo)) + geom_col()
ggplot(choropleth_summaries, aes(x = reorder(UF, pl), y = pl)) + geom_col()


# lucro prejuizo por setor ------------------------------------------------

lucro_preju_setor <- raw_data_pre2 %>%
  group_by(Setor) %>%
  summarize(lucro_preju = sum(
    as.numeric(
      str_replace(`Lucro / Prejuízo Líquido do Exercício`, ",", ".")),
    na.rm = T)
  ) %>%
  arrange(desc(lucro_preju))

ggplot(lucro_preju_setor) + geom_col(aes(y = reorder(Setor, lucro_preju), x = lucro_preju, fill = lucro_preju > 0))  


# waterfall - resultado ---------------------------------------------------

dados_waterfall <- raw_data_pre2 %>%
  select(
    dep = Dependência,
    dividendos = `Dividendos e Juros sobre Capital Próprio pagos ao Tesouro Estadual / Municipal (pago)`,
    subvencao = `Subvenções - Exercício`,
    reforco = `Reforço de Capital - Exercício`,
  ) %>%
  mutate(
    across(
      dividendos:reforco,
      ~ as.numeric(str_replace(.x, ",", "."))
    )
  ) %>%
  group_by(dep) %>%
  summarize(
    across(
      dividendos:reforco,
      ~ sum(.x)
    )
  ) %>%
  ungroup() %>%
  mutate(resultado = dividendos - subvencao - reforco)
  


# diversidade -------------------------------------------------------------

dados_diversidade_raw <- read_excel("dados-diversidade.xlsx")

dados_por_genero_cor <- dados_diversidade_raw %>%
  select(
    c("UF", "Estatal", "Setor", "Total de pessoas empregadas",
    "Mulheres brancas", "Mulheres pretas", 
    "Mulheres pardas", "Mulheres amarelas", "Mulheres indígenas", 
    "Mulheres sem informação de raça/cor", "Homens brancos", "Homens pretos", 
    "Homens pardos", "Homens amarelos", "Homens indígenas", "Homens sem informação de raça/cor"
    )
  ) %>%
  rename(total = `Total de pessoas empregadas`) %>%
  mutate(
    across(
      .cols = -c(UF, Estatal, Setor),
      .fns = ~as.numeric(.x)
    ),
    Setor = str_squish(Setor)
  ) %>%
  pivot_longer(
    cols = -c(UF, Estatal, Setor, total),
    names_to = c("genero", "cor"),
    names_pattern = "^(Mulheres|Homens) (.*)$",
    values_to = "contagem"
  ) %>%
  mutate(
    cor = case_match(
      cor,
      "brancas" ~ "Branca",
      "brancos" ~ "Branca",
      "pretas" ~ "Preta",
      "pretos" ~ "Preta",
      "pardas" ~ "Parda",
      "pardos" ~ "Parda",
      "amarelas" ~ "Amarela",
      "amarelos" ~ "Amarela",
      "indígenas" ~ "Indígena",
      "sem informação de raça/cor" ~ "Sem informação"
    )
  )

#calcula totais por uf e setor
totais_por_genero_cor <- dados_por_genero_cor %>%
  group_by(UF, Setor, genero, cor) %>%
  summarize(
    total = sum(total, na.rm = T),
    contagem = sum(contagem, na.rm = T)
  ) %>%
  ungroup()

totais_por_genero_cor_todas_ufs <- totais_por_genero_cor %>%
  mutate(UF = "Todas") %>%
  group_by(UF, Setor, genero, cor) %>%
  summarize(
    total = sum(total, na.rm = T),
    contagem = sum(contagem, na.rm = T)
  )

totais_por_genero_cor_todos_setores <- totais_por_genero_cor %>%
  mutate(Setor = "Todos") %>%
  group_by(UF, Setor, genero, cor) %>%
  summarize(
    total = sum(total, na.rm = T),
    contagem = sum(contagem, na.rm = T)
  )
  
totais_por_genero_cor_todos_setores_todas_ufs <- totais_por_genero_cor %>%
  mutate(Setor = "Todos", UF = "Todas") %>%
  group_by(UF, Setor, genero, cor) %>%
  summarize(
    total = sum(total, na.rm = T),
    contagem = sum(contagem, na.rm = T)
  )

completo_totais_por_genero_cor <- bind_rows(
  totais_por_genero_cor,
  totais_por_genero_cor_todas_ufs,
  totais_por_genero_cor_todos_setores,
  totais_por_genero_cor_todos_setores_todas_ufs
) %>%
  spread(genero, contagem) %>% #(1)
  mutate(Homens_pos = Mulheres, Mulheres_pos = 0, Total_agrupamento = Mulheres + Homens) %>%
  rename(Homens_contagem = Homens, Mulheres_contagem = Mulheres) %>%
  pivot_longer(
    cols = c("Homens_pos", "Mulheres_pos", "Homens_contagem", "Mulheres_contagem"),
    names_to = c("genero", ".value"),
    names_sep = "_" #(2)
  ) %>%
  mutate(
    genero = case_match(
      genero,
      "Mulheres" ~ "feminino",
      "Homens" ~ "masculino"
    )
  ) %>%
  filter(total != 0)

#(1): espalhando para poder calcular as posicoes iniciais das barras empilhadas
#(2): pulo do gato. Ele diz ao pivot_longer() que a parte depois de _ (pos e contagem) deve virar nomes de colunas, enquanto a primeira parte (Mulheres e Homens) vira os valores de genero.


# totais por genero

completo_totais_por_genero_intermed <- completo_totais_por_genero_cor %>%
  group_by(UF, Setor, genero, total) %>%
  summarise(contagem = sum(contagem)) %>%
  spread(genero, contagem)
  
# verifica inconsistencias
completo_totais_por_genero_intermed %>% mutate(verif = total - masculino - feminino) %>% filter(verif > 0)

completo_totais_por_genero <- completo_totais_por_genero_intermed %>%
  mutate(total = feminino + masculino, 
         feminino_pct = feminino / total,
         masculino_pct = masculino / total, 
         feminino_pos = 0, 
         masculino_pos = feminino_pct) %>%
  rename(
    feminino_label = feminino,
    masculino_label = masculino) %>%
  pivot_longer(
    cols = contains("_"),
    names_to = c("genero", ".value"),
    names_sep = "_"
  ) %>%
  mutate(
    categoria = "geral"
  )

### 

# "Total de pessoas na coordenação / supervisão", "Total de pessoas na alta liderança", "Total de pessoas na média liderança", 

dados_lideranca <- dados_diversidade_raw %>%
  select(
    c("UF", "Estatal", "Setor", "Mulheres brancas na alta liderança", 
      "Mulheres pretas na alta liderança", "Mulheres pardas na alta liderança", 
      "Mulheres amarelas na alta liderança", "Mulheres indígenas na alta liderança", 
      "Mulheres sem informação de raça/cor na alta liderança", 
      "Homens brancos na alta liderança", "Homens pretos na alta liderança", 
      "Homens pardos na alta liderança", "Homens amarelos na alta liderança", 
      "Homens indígenas na alta liderança", "Homens sem informação de raça/cor na alta liderança", 
      "Mulheres brancas na média liderança", 
      "Mulheres pretas na média liderança", "Mulheres pardas na média liderança", 
      "Mulheres amarelas na média liderança", "Mulheres indígenas na média liderança", 
      "Mulheres sem informação de raça/cor na média liderança", 
      "Homens brancos na média liderança", "Homens pretos na média liderança", 
      "Homens pardos na média liderança", "Homens amarelos na média liderança", 
      "Homens indígenas na média liderança", "Homens sem informação de raça/cor na média liderança", 
      "Mulheres brancas na coordenação / supervisão", 
      "Mulheres pretas na coordenação / supervisão", "Mulheres pardas na coordenação / supervisão", 
      "Mulheres amarelas na coordenação / supervisão", "Mulheres indígenas na coordenação / supervisão", 
      "Mulheres sem informação de raça/cor na coordenação / supervisão", 
      "Homens brancos na coordenação / supervisão", "Homens pretos na coordenação / supervisão", 
      "Homens pardos na coordenação / supervisão", "Homens amarelos na coordenação / supervisão", 
      "Homens indígenas na coordenação / supervisão", "Homens sem informação de raça/cor na coordenação / supervisão"
    )
  ) %>%
  mutate(
    across(
      .cols = -c(UF, Estatal, Setor),
      .fns = ~as.numeric(.x)
    ),
    Setor = str_squish(Setor) #(1)
  ) %>%
  pivot_longer(
    cols = matches("liderança|coordenação / supervisão"),
    names_to = c("genero", "raca", "categoria"),
    names_pattern = "^(Mulheres|Homens) (.*?) na (.+)$",
    values_to = "contagem"
  )
#(1) acontecia de "Setor" aparecer ora como "ABASTECIMENTO DE \r\nALIMENTOS E OUTROS \r\nINSUMOS", ora como "ABASTECIMENTO DE ALIMENTOS E OUTROS INSUMOS", o que aparentemente duplicava os registros. Squish resolve isso, substituindo \r e \n por espaços. 

totais_lideranca_genero <- dados_lideranca %>%
  group_by(UF, Setor, genero, categoria) %>%
  summarize(
    contagem = sum(contagem, na.rm = T)
  ) %>%
  ungroup()

totais_lideranca_genero_todas_ufs <- totais_lideranca_genero %>%
  mutate(UF = "Todas") %>%
  group_by(UF, Setor, genero, categoria) %>%
  summarize(
    contagem = sum(contagem, na.rm = T)
  ) %>%
  ungroup()

totais_lideranca_genero_todos_setores <- totais_lideranca_genero %>%
  mutate(Setor = "Todos") %>%
  group_by(UF, Setor, genero, categoria) %>%
  summarize(
    contagem = sum(contagem, na.rm = T)
  ) %>%
  ungroup()

totais_lideranca_genero_todos_setores_todas_ufs <- totais_lideranca_genero %>%
  mutate(Setor = "Todos", UF = "Todas") %>%
  group_by(UF, Setor, genero, categoria) %>%
  summarize(
    contagem = sum(contagem, na.rm = T)
  ) %>%
  ungroup()

dados_lideranca_preparados <- bind_rows(
  totais_lideranca_genero,
  totais_lideranca_genero_todas_ufs,
  totais_lideranca_genero_todos_setores,
  totais_lideranca_genero_todos_setores_todas_ufs
) %>%
  mutate(
    genero = case_match(
      genero,
      "Mulheres" ~ "feminino",
      "Homens" ~ "masculino"
    )
  )%>%
  spread(genero, contagem) %>%
  mutate(total = feminino + masculino, 
         feminino_pct = feminino / total,
         masculino_pct = masculino / total, 
         feminino_pos = 0, 
         masculino_pos = feminino_pct) %>%
  rename(
    feminino_label = feminino,
    masculino_label = masculino) %>%
  pivot_longer(
    cols = contains("_"),
    names_to = c("genero", ".value"),
    names_sep = "_" #(2)
  ) %>%
  bind_rows( # adiciona os percentuais gerais da empresa
    completo_totais_por_genero
  ) %>%
  filter(
    total != 0
  )

# output ------------------------------------------------------------------

output <- list(
  mapa = mapa_ufs_simp_digitos,
  dados = data_com_posicoes,
  qde = qde,
  categorias = list(
    setor = qde_por_setor,
    uf = qde_por_uf
  ),
  lucro_preju = lucro_preju,
  coropletico = choropleth_summaries,
  lucro_preju_setor = lucro_preju_setor,
  resultado = dados_waterfall,
  diversidade_totais = completo_totais_por_genero_cor,
  diversidade_lideranca = dados_lideranca_preparados,
  dados_historicos = dados_historicos
)

jsonlite::write_json(output, "dados.json")




contagem <- data_com_posicoes %>%
  count(UF, Setor)

ggplot(contagem) + geom_raster(aes(x = UF, y = Setor, fill = n)) + 
  geom_text(aes(x = UF, y = Setor, label = n), color = "gray") +
  colorspace::scale_fill_continuous_sequential(palette = "BurgYl") +
  theme_bw()