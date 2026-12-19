program AnalisadorPrimos;

var
  numero, divisor, quantidade, soma: Integer;
  primo: Boolean;

begin
  quantidade := 0;
  soma := 0;

  WriteLn('================================');
  WriteLn('     NITRO PASCAL - PRIMOS');
  WriteLn('================================');
  WriteLn('');

  for numero := 2 to 100 do
  begin
    primo := True;
    divisor := 2;

    while (divisor * divisor <= numero) and primo do
    begin
      if (numero mod divisor = 0) then
        primo := False;

      divisor := divisor + 1;
    end;

    if primo then
    begin
      quantidade := quantidade + 1;
      soma := soma + numero;

      WriteLn('Numero primo encontrado: ', numero);
    end;
  end;

  WriteLn('');
  WriteLn('================================');
  WriteLn('Total de primos: ', quantidade);
  WriteLn('Soma dos primos: ', soma);
  WriteLn('================================');

  if quantidade > 20 then
    WriteLn('Analise concluida com sucesso!')
  else
    WriteLn('Poucos primos encontrados.');
end.
